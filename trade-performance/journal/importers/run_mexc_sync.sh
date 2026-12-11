#!/bin/bash
# Legacy scheduler entrypoint; BingX is primary. Never expose signed API errors.
set -u
TP="$(cd "$(dirname "$0")/../.." && pwd)" || exit 1
PY="${JOURNAL_PYTHON:-$TP/prop-agents/.venv/bin/python}"
/usr/bin/python3 -B "$TP/journal/importers/sync_deadline.py" 1200 "$PY" -B "$TP/journal/importers/bingx_api_sync.py" >/dev/null 2>&1
RC=$?
if [ "$RC" -ne 0 ]; then
  printf 'journal-sync failed stage=bingx rc=%s\n' "$RC"
  exit "$RC"
fi
OUT=$(/usr/bin/python3 -B "$TP/journal/importers/sync_deadline.py" 1500 "$PY" -B "$TP/journal/review/auto_review.py" --limit 1 2>/dev/null)
RC=$?
if [ "$RC" -ne 0 ]; then
  printf 'journal-sync failed stage=review rc=%s\n' "$RC"
  exit "$RC"
fi
# Worker emits only a short event receipt; unchanged and baseline runs are quiet.
if [ -n "$OUT" ]; then printf '%s\n' "$OUT"; fi
exit 0
