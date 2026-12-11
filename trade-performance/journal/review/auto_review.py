#!/usr/bin/env python3
"""Single-host durable BingX review queue; no paid API or Safari fallback."""
import hashlib
import argparse
import time
import fcntl
import os
from contextlib import contextmanager
import json
import subprocess
import sys
from pathlib import Path
import sqlite3
import uuid
from decimal import Decimal

# Explicit material fields only: never hash recomputation timestamps or AI outputs.
FIELDS = set('id organization_id account_id instrument_id status side opened_at closed_at '
             'entry_avg exit_avg max_qty gross_pnl fees funding net_pnl stop_is_liquidation '
             'planned_stop r_multiple leverage margin_mode entry_reason emotion_before '
             'emotion_after followed_plan confidence playbook_id executor executions notes '
             'violations funding_entries'.split())
NUMBERS = set('entry_avg exit_avg max_qty gross_pnl fees funding net_pnl planned_stop '
              'r_multiple leverage confidence price qty fee_quote realized_pnl amount'.split())


def canonical(value, key=''):
    if key in NUMBERS and value is not None:
        number = Decimal(str(value))
        if not number.is_finite():
            raise ValueError('Non-finite economic value')
        text = format(number, 'f')
        return (text.rstrip('0').rstrip('.') if '.' in text else text) if number else '0'
    if isinstance(value, dict):
        return {k: canonical(v, k) for k, v in sorted(value.items())}
    if isinstance(value, (list, tuple)):
        return sorted((canonical(v) for v in value), key=lambda v: json.dumps(v, sort_keys=True))
    if isinstance(value, Decimal):
        return format(value.normalize(), 'f')
    return value


@contextmanager
def guard(path):
    fd = os.open(str(path), os.O_CREAT | os.O_RDWR, 0o600)
    try:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield None
        else:
            yield fd
    finally:
        # Do NOT LOCK_UN: inherited open-file description must retain the lock
        # while a reviewer survives parent death (or normal parent shutdown).
        os.close(fd)


class Queue:
    def __init__(self, path):
        self.db = sqlite3.connect(str(path))
        self.db.row_factory = sqlite3.Row
        self.db.execute('PRAGMA synchronous=FULL')
        self.db.executescript('''
            CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS seen (trade_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS jobs (
                id TEXT PRIMARY KEY, trade_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
                next_at REAL NOT NULL DEFAULT 0, UNIQUE(trade_id, fingerprint));
        ''')

    def close(self):
        self.db.close()

    def jobs(self):
        return [dict(row) for row in self.db.execute('SELECT * FROM jobs ORDER BY rowid')]

    def scan(self, snapshots, seeds=frozenset()):
        snapshots = list(snapshots)
        ids = {str(s['id']) for s in snapshots}
        if seeds - ids:
            raise ValueError('Historical seed not in BingX scope')
        count = 0
        with self.db:
            first = not self.db.execute("SELECT 1 FROM meta WHERE key='baseline'").fetchone()
            for snapshot in snapshots:
                tid, digest = str(snapshot['id']), fingerprint(snapshot)
                prior = self.db.execute('SELECT fingerprint FROM seen WHERE trade_id=?', (tid,)).fetchone()
                if tid in seeds or (not first and (prior is None or prior[0] != digest)):
                    count += self.db.execute('INSERT OR IGNORE INTO jobs(id,trade_id,fingerprint) VALUES(?,?,?)',
                                             (str(uuid.uuid4()), tid, digest)).rowcount
                count += self.db.execute("UPDATE jobs SET status='pending' WHERE trade_id=? "
                                         "AND fingerprint=? AND status='superseded'",
                                         (tid, digest)).rowcount
                self.db.execute('INSERT OR REPLACE INTO seen VALUES(?,?)', (tid, digest))
            self.db.execute("INSERT OR IGNORE INTO meta VALUES('baseline','1')")
        return count


SOURCE = 'bingx-auto-v1'


class Store:
    def __init__(self, conn):
        # CLI supplies autocommit=True: no transaction spans a model invocation.
        self.conn = conn

    def snapshots(self):
        # One statement gives one MVCC snapshot. Only explicit economic child
        # fields: execution UUID churn and generated annotations cannot trigger AI.
        with self.conn.cursor() as cur:
            cur.execute("""SELECT (to_jsonb(t) || jsonb_build_object(
                'executions', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'executed_at',e.executed_at,'side',e.side,'price',e.price,'qty',e.qty,
                    'fee_quote',e.fee_quote,'realized_pnl',e.realized_pnl,
                    'is_liquidation',e.is_liquidation)) FROM executions e WHERE e.trade_id=t.id),'[]'::jsonb),
                'funding_entries', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'occurred_at',l.occurred_at,'amount',l.amount)) FROM ledger_entries l
                    WHERE l.trade_id=t.id AND l.kind='FUNDING'),'[]'::jsonb),
                'notes',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',n.kind,
                    'text',coalesce(n.transcript,n.text))) FROM notes n
                    WHERE n.deleted_at IS NULL AND n.organization_id=t.organization_id
                      AND (n.trade_id=t.id OR (n.trade_id IS NULL
                        AND n.day_date=(t.opened_at AT TIME ZONE 'Europe/Moscow')::date))),'[]'::jsonb),
                'violations',coalesce((SELECT jsonb_agg(jsonb_build_object('code',r.code,'text',r.text))
                    FROM trade_rule_violations v JOIN rules r ON r.id=v.rule_id
                    WHERE v.trade_id=t.id),'[]'::jsonb)))::text
                FROM trades t JOIN accounts a ON a.id=t.account_id AND a.organization_id=t.organization_id
                JOIN organizations o ON o.id=t.organization_id
                JOIN venues v ON v.id=a.venue_id
                JOIN instruments i ON i.id=t.instrument_id AND i.venue_id=a.venue_id
                JOIN users u ON u.id=a.user_id
                WHERE a.name='BingX Futures' AND o.slug='german' AND v.slug='bingx'
                  AND u.telegram_user_id=7098788894 AND t.deleted_at IS NULL
                ORDER BY t.opened_at,t.id""")
            return [json.loads(row[0], parse_float=Decimal) for row in cur.fetchall()]

    def matches(self, job):
        return any(str(s['id']) == job['trade_id'] and fingerprint(s) == job['fingerprint']
                   for s in self.snapshots())

    def receipt(self, job):
        with self.conn.cursor() as cur:
            cur.execute("""SELECT EXISTS(SELECT 1 FROM ai_reviews r
                JOIN llm_calls c ON c.ai_review_id=r.id
                WHERE r.id=%s AND r.trade_id=%s AND r.kind='trade' AND r.status='done'
                  AND r.findings->>'auto_source'=%s AND r.findings->>'auto_fingerprint'=%s
                  AND length(trim(r.content_md))>0
                  AND r.findings->>'agent'='bingx-visual-codex-v1'
                  AND r.findings->>'chart_sha256' ~ '^[0-9a-f]{64}$'
                  AND c.prompt_hash=r.findings->>'input_hash'
                  AND length(trim(c.response))>0 AND c.status='ok'
                  AND c.provider='openai-codex' AND c.billing='SUBSCRIPTION')""",
                        (job['id'], job['trade_id'], SOURCE, job['fingerprint']))
            return bool(cur.fetchone()[0])

    def prepare(self, job):
        meta = {'auto_source': SOURCE, 'auto_fingerprint': job['fingerprint'],
                'auto_attempt': job['attempts']}
        with self.conn.cursor() as cur:
            cur.execute("""INSERT INTO ai_reviews AS r
                (id,organization_id,user_id,trade_id,kind,status,content_md,findings)
                SELECT %s,t.organization_id,a.user_id,t.id,'trade','running',NULL,%s::jsonb
                FROM trades t JOIN accounts a ON a.id=t.account_id AND a.organization_id=t.organization_id
                JOIN organizations o ON o.id=t.organization_id
                JOIN venues v ON v.id=a.venue_id
                JOIN instruments i ON i.id=t.instrument_id AND i.venue_id=a.venue_id
                JOIN users u ON u.id=a.user_id
                WHERE t.id=%s AND a.name='BingX Futures' AND o.slug='german' AND v.slug='bingx'
                  AND u.telegram_user_id=7098788894 AND t.deleted_at IS NULL
                ON CONFLICT (id) DO UPDATE SET status='running',
                    findings=coalesce(r.findings,'{}'::jsonb) || EXCLUDED.findings
                WHERE r.trade_id=EXCLUDED.trade_id AND r.status IN ('pending','running','failed')
                  AND r.organization_id=EXCLUDED.organization_id AND r.user_id=EXCLUDED.user_id
                  AND r.findings->>'auto_source'='bingx-auto-v1'
                  AND r.findings->>'auto_fingerprint'=EXCLUDED.findings->>'auto_fingerprint'
                RETURNING id""", (job['id'], json.dumps(meta), job['trade_id']))
            if not cur.fetchone():
                raise ValueError('Automatic review row not owned or no longer active')
        self.conn.commit()

    def fail(self, job):
        with self.conn.cursor() as cur:
            cur.execute("""UPDATE ai_reviews SET status='failed' WHERE id=%s AND trade_id=%s
                AND status IN ('pending','running','done') AND findings->>'auto_source'=%s
                AND findings->>'auto_fingerprint'=%s""",
                        (job['id'], job['trade_id'], SOURCE, job['fingerprint']))
        self.conn.commit()


def run_review(job, lock_fd, out):
    report = out / job['id']
    # Quiet/redacted boundary: never forward child tracebacks or signed URLs.
    result = subprocess.run([sys.executable, '-B', str(Path(__file__).with_name('bingx_review.py')),
                             '--trade', job['trade_id'], '--capture', '--force', '--workers', '1',
                             '--running-review-id', job['id'], '--out', str(report)],
                            pass_fds=(lock_fd,), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return result.returncode


def process(queue, store, snapshots, run, now, max_attempts=3, limit=4):
    current = {str(s['id']): fingerprint(s) for s in snapshots}
    done = failed = processed = 0
    for job in queue.jobs():
        if job['status'] in ('done', 'superseded'):
            continue
        if current.get(job['trade_id']) != job['fingerprint'] or not store.matches(job):
            store.fail(job)
            with queue.db:
                queue.db.execute("UPDATE jobs SET status='superseded' WHERE id=?", (job['id'],))
            continue
        # A previous child may have committed before its parent died.
        if store.receipt(job):
            with queue.db:
                queue.db.execute("UPDATE jobs SET status='done' WHERE id=?", (job['id'],))
            done += 1
            continue
        if job['attempts'] >= max_attempts:
            store.fail(job)
            with queue.db:
                queue.db.execute("UPDATE jobs SET status='failed' WHERE id=?", (job['id'],))
            failed += 1
            continue
        if job['next_at'] > now or processed >= limit:
            continue
        processed += 1
        attempt = job['attempts'] + 1
        with queue.db:
            queue.db.execute("UPDATE jobs SET status='running',attempts=?,next_at=? WHERE id=?",
                             (attempt, now + 60 * 2 ** (attempt - 1), job['id']))
        job['attempts'] = attempt
        try:
            store.prepare(job)  # Its transaction is committed before inference.
            run(job)
            if not store.receipt(job):
                raise RuntimeError('Review receipt missing')
            if not store.matches(job):
                store.fail(job)
                with queue.db:
                    queue.db.execute("UPDATE jobs SET status='superseded' WHERE id=?", (job['id'],))
                failed += 1
                continue
        except Exception:
            with queue.db:
                queue.db.execute("UPDATE jobs SET status='failed' WHERE id=?", (job['id'],))
            store.fail(job)
            failed += 1
        else:
            with queue.db:
                queue.db.execute("UPDATE jobs SET status='done' WHERE id=?", (job['id'],))
            done += 1
    return done, failed


def fingerprint(snapshot):
    material = canonical({k: v for k, v in snapshot.items() if k in FIELDS})
    return hashlib.sha256(json.dumps(material, sort_keys=True, ensure_ascii=False,
                                     separators=(',', ':')).encode()).hexdigest()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--state', type=Path, default=Path(__file__).parents[1] / 'data/auto-review.sqlite')
    parser.add_argument('--enqueue-existing', action='append', type=uuid.UUID, default=[], metavar='UUID')
    parser.add_argument('--limit', type=int, default=4)
    args = parser.parse_args(argv)
    if args.limit < 1:
        parser.error('--limit must be positive')
    os.umask(0o077)
    args.state = args.state.resolve()
    args.state.parent.mkdir(parents=True, exist_ok=True)
    with guard(Path(str(args.state) + '.lock')) as fd:
        if fd is None:
            return 75 if args.enqueue_existing else 0
        import psycopg
        import ai_review as ar
        ar.env()
        queue = Queue(args.state)
        try:
            with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True,
                                 connect_timeout=10, options='-c timezone=UTC') as conn:
                store = Store(conn)
                snapshots = store.snapshots()
                enqueued = queue.scan(snapshots, seeds={str(tid) for tid in args.enqueue_existing})
                done, failed = process(queue, store, snapshots,
                                       lambda job: run_review(job, fd, args.state.parent / 'reports/auto'),
                                       now=time.time(), limit=args.limit)
                if enqueued or done or failed:
                    print('journal-auto enqueued=%d done=%d failed=%d' % (enqueued, done, failed))
                return 1 if failed else 0
        finally:
            queue.close()


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        print('journal-auto failed stage=worker', file=sys.stderr)
        sys.exit(1)
