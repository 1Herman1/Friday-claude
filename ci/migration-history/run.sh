#!/usr/bin/env bash
# CI service owns PostgreSQL lifetime. No daemon or process-group controller.
set -euo pipefail
cd "$(dirname "$0")"
[[ "${GITHUB_ACTIONS:-}" == true && "${CI:-}" == true && "$(uname -s)" == Linux ]] || { echo 'CI Linux service only'; exit 2; }
[[ "${PS_CI_PORT:-}" =~ ^[0-9]+$ ]] && (( PS_CI_PORT > 0 && PS_CI_PORT <= 65535 )) || exit 2
[[ ! -e results ]] || { echo 'Use a fresh CI checkout'; exit 2; }
mkdir results
on_exit() {
  local rc=$?
  if (( rc != 0 )); then
    printf '{"status":"FAILED_FUNCTIONAL_CI","exit":%s,"oldMacProbe":"BLOCKED_UNCHANGED","releaseAccepted":false}\n' "$rc" >results/verdict.json
  fi
}
trap on_exit EXIT
export CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1
unset DATABASE_URL PRISMA_SCHEMA_ENGINE_BINARY PRISMA_QUERY_ENGINE_LIBRARY NODE_OPTIONS
CLI="$PWD/node_modules/prisma/build/index.js"
FULL=projects/perfect-skin/server/prisma/schema.prisma
BASE=baseline24/schema.prisma
# Explicit, synthetic CI service URL only; caller cannot provide a DB URL.
service="postgresql://ps_ci:ps_ci_ephemeral@127.0.0.1:${PS_CI_PORT}"
export PS_DATABASE_URL="$service/postgres?schema=public"
record() {
  local name="$1"; shift
  local rc=0
  "$@" >"results/$name.stdout" 2>"results/$name.stderr" || rc=$?
  printf '%s\n' "$rc" >"results/$name.exit"
  cat "results/$name.stdout"
  cat "results/$name.stderr" >&2
  return "$rc"
}
# psql ignores user configuration and inherited PG connection/options variables.
# Strip only the fixed Prisma schema suffix for libpq; leave Prisma's URL intact.
sql() { env -i PATH="$PATH" LC_ALL=C PGCONNECT_TIMEOUT=10 psql -X -A -t -v ON_ERROR_STOP=1 --dbname="${PS_DATABASE_URL%\?schema=public}" "$@"; }
history() {
  record "$1" sql -f history.sql
  python3 history.py history "results/$1.stdout" "$2"
}
deploy() {
  record "$1-deploy" node "$CLI" migrate deploy --schema "$2"
  record "$1-status" node "$CLI" migrate status --schema "$2"
}
record versions node "$CLI" --version
node -e 'for (const n of ["prisma", "@prisma/client"]) if (require(n+"/package.json").version !== "5.22.0") throw Error(n+" version")'
record pg-version sql -c "DO \$\$ BEGIN IF current_user <> 'ps_ci' OR current_database() <> 'postgres' OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999 THEN RAISE EXCEPTION 'wrong CI service'; END IF; END \$\$; SELECT version();"
# These names must be absent in the brand-new service. Never drop/reuse a DB.
record create-fresh sql -c 'CREATE DATABASE ps_fresh;'
record create-upgrade sql -c 'CREATE DATABASE ps_upgrade;'
record generate node "$CLI" generate --schema "$FULL"
test -f node_modules/.prisma/ps-client/index.js
node -e 'require("./node_modules/.prisma/ps-client")'
for mode in fresh upgrade; do
  export PS_DATABASE_URL="$service/ps_$mode?schema=public"
  record "$mode-empty" sql -c "DO \$\$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public') THEN RAISE EXCEPTION 'database not empty'; END IF; END \$\$;"
  if [[ "$mode" == upgrade ]]; then
    deploy baseline24 "$BASE"
    history baseline24-history 24
    record legacy-insert sql -f legacy.sql
    record legacy-before sql -f legacy-snapshot.sql
  fi
  deploy "$mode-first" "$FULL"
  history "$mode-first-history" 25
  if [[ "$mode" == upgrade ]]; then
    python3 history.py prefix results/upgrade-first-history.stdout results/baseline24-history.stdout
    record legacy-after sql -f legacy-snapshot.sql
    python3 history.py same results/legacy-after.stdout results/legacy-before.stdout
    record legacy-check sql -f legacy-check.sql
  fi
  deploy "$mode-repeat" "$FULL"
  history "$mode-repeat-history" 25
  python3 history.py same "results/$mode-repeat-history.stdout" "results/$mode-first-history.stdout"
  if [[ "$mode" == upgrade ]]; then
    record legacy-repeat sql -f legacy-snapshot.sql
    python3 history.py same results/legacy-repeat.stdout results/legacy-before.stdout
    record legacy-repeat-check sql -f legacy-check.sql
  fi
done
printf '%s\n' '{"status":"PASS_FUNCTIONAL_CI","groupsPassed":2,"oldMacProbe":"BLOCKED_UNCHANGED","releaseAccepted":false}' >results/verdict.json
