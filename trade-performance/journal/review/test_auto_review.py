"""Private offline fixtures only. No importer, env loader, DB or model calls."""
import importlib.util
import json
import unittest
import tempfile
from pathlib import Path
from decimal import Decimal

spec = importlib.util.find_spec('auto_review')
a = __import__('auto_review') if spec else None


class FingerprintTest(unittest.TestCase):
    def test_numeric_canonicalization_does_not_round_distinct_economics(self):
        left = {'id': 't', 'entry_avg': '0.123456789012345678901234567891'}
        right = {'id': 't', 'entry_avg': '0.123456789012345678901234567892'}
        self.assertNotEqual(a.fingerprint(left), a.fingerprint(right))

    def test_economics_stable_across_format_and_order(self):
        self.assertIsNotNone(a, 'automatic review worker is missing')
        left = {'id': 'trade', 'entry_avg': Decimal('1.000'), 'updated_at': 'old',
                'executions': [{'price': Decimal('2.00')}, {'price': 1}], 'notes': ['why']}
        right = {'notes': ['why'], 'executions': [{'price': '1.0'}, {'price': '2'}],
                 'entry_avg': '1', 'id': 'trade', 'updated_at': 'new', 'unrealized_pnl': 12}
        self.assertEqual(a.fingerprint(left), a.fingerprint(right))
        right['notes'] = ['different reason']
        self.assertNotEqual(a.fingerprint(left), a.fingerprint(right))


class QueueTest(unittest.TestCase):
    def test_superseded_current_state_is_recovered_even_when_seen_did_not_change(self):
        with tempfile.TemporaryDirectory() as tmp:
            q = a.Queue(Path(tmp) / 'q')
            snap = {'id': 't'}
            q.scan([snap], seeds={'t'})
            with q.db:
                q.db.execute("UPDATE jobs SET status='superseded'")
            self.assertEqual(q.scan([snap]), 1)
            self.assertEqual(q.jobs()[0]['status'], 'pending')
            q.close()

    def test_return_to_superseded_fingerprint_revives_unfinished_job(self):
        with tempfile.TemporaryDirectory() as tmp:
            q = a.Queue(Path(tmp) / 'q')
            snap = {'id': 't', 'status': 'OPEN'}
            q.scan([snap], seeds={'t'})
            job = q.jobs()[0]
            with q.db:
                q.db.execute("UPDATE jobs SET status='superseded'")
            q.scan([{'id': 't', 'status': 'CLOSED'}])
            q.scan([snap])
            restored = next(j for j in q.jobs() if j['id'] == job['id'])
            self.assertEqual(restored['status'], 'pending')
            self.assertEqual(len(q.jobs()), 2)
            q.close()

    def test_baseline_change_restart_duplicate_and_explicit_seed(self):
        self.assertTrue(hasattr(a, 'Queue'), 'durable queue is missing')
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'queue.sqlite'
            old = {'id': 'old', 'status': 'OPEN'}
            q = a.Queue(path)
            self.assertEqual(q.scan([old]), 0)
            self.assertEqual(q.jobs(), [])
            old['status'] = 'CLOSED'
            self.assertEqual(q.scan([old]), 1)
            q.close()
            q = a.Queue(path)
            self.assertEqual(q.scan([old]), 0)
            self.assertEqual(len(q.jobs()), 1)
            self.assertEqual(q.scan([old], seeds={'old'}), 0)
            self.assertEqual(q.scan([old, {'id': 'new'}]), 1)
            q.close()
            seeded = a.Queue(Path(tmp) / 'seed.sqlite')
            self.assertEqual(seeded.scan([old], seeds={'old'}), 1)
            seeded.close()


class WorkerTest(unittest.TestCase):
    def test_committed_receipt_survives_child_nonzero_after_commit(self):
        from unittest.mock import MagicMock
        with tempfile.TemporaryDirectory() as tmp:
            q = a.Queue(Path(tmp) / 'q')
            snap = {'id': 't'}
            q.scan([snap], seeds={'t'})
            store = MagicMock()
            store.receipt.side_effect = [False, True]
            self.assertEqual(a.process(q, store, [snap], lambda job: 1, now=0), (1, 0))
            self.assertFalse(store.fail.called)
            q.close()

    def test_source_change_during_inference_rejects_stale_card_result(self):
        from unittest.mock import MagicMock
        with tempfile.TemporaryDirectory() as tmp:
            q = a.Queue(Path(tmp) / 'q')
            snap = {'id': 't', 'status': 'OPEN'}
            q.scan([snap], seeds={'t'})
            store = MagicMock()
            store.receipt.side_effect = [False, True]
            store.matches.side_effect = [True, False]
            run = MagicMock(return_value=0)
            self.assertEqual(a.process(q, store, [snap], run, now=0), (0, 1))
            self.assertEqual(q.jobs()[0]['status'], 'superseded')
            store.fail.assert_called_once()
            q.close()

    def test_retry_budget_is_bounded_and_exhaustion_remains_failure(self):
        from unittest.mock import MagicMock
        with tempfile.TemporaryDirectory() as tmp:
            q = a.Queue(Path(tmp) / 'q')
            snap = {'id': 't'}
            q.scan([snap], seeds={'t'})
            store = MagicMock()
            store.receipt.return_value = False
            run = MagicMock(return_value=1)
            for now in (100, 160, 280):
                self.assertEqual(a.process(q, store, [snap], run, now=now), (0, 1))
            self.assertEqual(a.process(q, store, [snap], run, now=1000), (0, 1))
            self.assertEqual(run.call_count, 3)
            self.assertEqual(q.jobs()[0]['attempts'], 3)
            q.close()

    def test_running_crash_reconciles_exact_receipt_before_retry_budget(self):
        from unittest.mock import MagicMock
        with tempfile.TemporaryDirectory() as tmp:
            q = a.Queue(Path(tmp) / 'q')
            snap = {'id': 't'}
            q.scan([snap], seeds={'t'})
            with q.db:
                q.db.execute("UPDATE jobs SET status='running',attempts=3,next_at=99999")
            store = MagicMock()
            store.receipt.return_value = True
            run = MagicMock()
            self.assertEqual(a.process(q, store, [snap], run, now=0), (1, 0))
            self.assertFalse(run.called)
            self.assertEqual(q.jobs()[0]['status'], 'done')
            q.close()

    def test_superseded_work_retires_owned_database_row_without_inference(self):
        from unittest.mock import MagicMock
        with tempfile.TemporaryDirectory() as tmp:
            q = a.Queue(Path(tmp) / 'q')
            q.scan([{'id': 't', 'status': 'OPEN'}], seeds={'t'})
            store = MagicMock()
            run = MagicMock()
            a.process(q, store, [{'id': 't', 'status': 'CLOSED'}], run, now=0)
            self.assertEqual(q.jobs()[0]['status'], 'superseded')
            self.assertFalse(run.called)
            store.fail.assert_called_once()
            q.close()

    def test_failed_or_unreceipted_work_is_durable_and_retried(self):
        self.assertTrue(hasattr(a, 'process'), 'recoverable processor missing')
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'q'
            q = a.Queue(path)
            snap = {'id': 'trade', 'status': 'CLOSED'}
            q.scan([snap], seeds={'trade'})
            class Store:
                ok = False
                starts = []
                def matches(self, job):
                    return True
                def receipt(self, job):
                    return self.ok
                def prepare(self, job):
                    self.starts.append(job['id'])
                def fail(self, job):
                    pass
            store = Store()
            calls = []
            def run(job):
                calls.append(job['id'])
                return 0  # Successful process without actual receipt must fail.
            self.assertEqual(a.process(q, store, [snap], run, now=100), (0, 1))
            job = q.jobs()[0]
            self.assertEqual((job['status'], job['attempts'], job['next_at']), ('failed', 1, 160))
            q.close()
            q = a.Queue(path)
            self.assertEqual(a.process(q, store, [snap], run, now=159), (0, 0))
            self.assertEqual(len(calls), 1)
            def good(job):
                store.ok = True
                return 0
            self.assertEqual(a.process(q, store, [snap], good, now=160), (1, 0))
            self.assertEqual(q.jobs()[0]['status'], 'done')
            self.assertEqual(store.starts, [job['id'], job['id']])
            self.assertEqual(a.process(q, store, [snap], run, now=1000), (0, 0))
            q.close()


class StoreTest(unittest.TestCase):
    def test_store_sql_identifiers_match_frozen_real_prisma_schema(self):
        # Identifier/type contract only; real PostgreSQL PREPARE is a parent gate.
        import re
        from unittest.mock import MagicMock
        schema = json.loads((Path(__file__).parent / '.fixtures/schema-columns.json').read_text())['tables']
        conn = MagicMock()
        cur = conn.cursor.return_value.__enter__.return_value
        cur.fetchall.return_value = []
        cur.fetchone.return_value = ('job',)
        store = a.Store(conn)
        job = {'id': 'job', 'trade_id': 'trade', 'fingerprint': 'digest', 'attempts': 1}
        store.snapshots()
        store.prepare(job)
        store.receipt(job)
        store.fail(job)
        statements = [call.args[0] for call in cur.execute.call_args_list]
        self.assertEqual(len(statements), 4)
        for sql in statements:
            aliases = {'EXCLUDED': set(schema['ai_reviews'])}
            for table, alias in re.findall(r'(?:FROM|JOIN|INTO)\s+(\w+)(?:\s+AS)?\s+(\w+)', sql):
                self.assertIn(table, schema)
                aliases.setdefault(alias, set()).update(schema[table])
            for alias, column in re.findall(r'\b(\w+)\.(\w+)\b', sql):
                self.assertIn(alias, aliases, (alias, sql))
                self.assertIn(column, aliases[alias], (alias, column))
            insert = re.search(r'INSERT INTO (\w+)(?: AS \w+)?\s*\(([^)]+)\)', sql)
            if insert:
                for column in insert[2].split(','):
                    self.assertIn(column.strip(), schema[insert[1]])
        self.assertEqual(schema['rules']['code'], 'String')
        self.assertEqual(schema['rules']['text'], 'String')
        self.assertEqual(schema['accounts']['user_id'], 'String?')
        self.assertEqual(schema['ai_reviews']['status'], 'String')
        self.assertEqual(schema['ai_reviews']['findings'], 'Json?')

    def test_discovery_and_prepare_share_actor_organization_and_venue_scope(self):
        from unittest.mock import MagicMock
        conn = MagicMock()
        cur = conn.cursor.return_value.__enter__.return_value
        cur.fetchall.return_value = []
        store = a.Store(conn)
        store.snapshots()
        snapshot_sql = cur.execute.call_args.args[0]
        cur.fetchone.return_value = ('job',)
        store.prepare({'id': 'job', 'trade_id': 'trade', 'fingerprint': 'digest', 'attempts': 1})
        prepare_sql = cur.execute.call_args.args[0]
        for sql in (snapshot_sql, prepare_sql):
            for token in ('a.organization_id=t.organization_id', 'v.id=a.venue_id',
                          "v.slug='bingx'", 'i.venue_id=a.venue_id',
                          'u.id=a.user_id', 'u.telegram_user_id=7098788894',
                          "o.slug='german'", "a.name='BingX Futures'"):
                self.assertIn(token, sql)
        self.assertIn('r.organization_id=EXCLUDED.organization_id', prepare_sql)
        self.assertIn('r.user_id=EXCLUDED.user_id', prepare_sql)

    def test_retire_stale_owned_result_checks_fingerprint_and_can_fail_done(self):
        from unittest.mock import MagicMock
        conn = MagicMock()
        job = {'id': 'job', 'trade_id': 'trade', 'fingerprint': 'digest'}
        a.Store(conn).fail(job)
        cur = conn.cursor.return_value.__enter__.return_value
        sql, params = cur.execute.call_args.args
        self.assertIn("status IN ('pending','running','done')", sql)
        self.assertIn("findings->>'auto_fingerprint'=%s", sql)
        self.assertEqual(params, ('job', 'trade', 'bingx-auto-v1', 'digest'))

    def test_discovery_preserves_numeric_precision_before_fingerprinting(self):
        from unittest.mock import MagicMock
        conn = MagicMock()
        cur = conn.cursor.return_value.__enter__.return_value
        cur.fetchall.return_value = [('{"id":"t","entry_avg":0.1234567890123456789}',)]
        rows = a.Store(conn).snapshots()
        self.assertIsInstance(rows[0], dict)
        self.assertEqual(rows[0]['entry_avg'], Decimal('0.1234567890123456789'))
        self.assertIn('::text', cur.execute.call_args.args[0])

    def test_exact_subscription_receipt_and_committed_owned_running_row(self):
        self.assertTrue(hasattr(a, 'Store'), 'PostgreSQL adapter missing')
        from unittest.mock import MagicMock
        conn = MagicMock()
        cur = conn.cursor.return_value.__enter__.return_value
        store = a.Store(conn)
        job = {'id': 'job', 'trade_id': 'trade', 'fingerprint': 'digest', 'attempts': 2}
        cur.fetchone.return_value = (False,)
        self.assertFalse(store.receipt(job))
        sql, params = cur.execute.call_args.args
        for token in ('r.id=%s', 'r.trade_id=%s', "r.status='done'", "c.status='ok'",
                      "c.provider='openai-codex'", "c.billing='SUBSCRIPTION'", 'auto_fingerprint',
                      'content_md', 'chart_sha256', 'input_hash', 'prompt_hash', 'response'):
            self.assertIn(token, sql)
        self.assertEqual(params, ('job', 'trade', 'bingx-auto-v1', 'digest'))
        cur.fetchone.return_value = ('job',)
        store.prepare(job)
        sql, params = cur.execute.call_args.args
        self.assertIn('ON CONFLICT (id)', sql)
        self.assertIn('auto_source', sql)
        self.assertIn("status='running'", sql)
        self.assertEqual(conn.commit.call_count, 1)
        self.assertEqual(json.loads(params[1])['auto_attempt'], 2)
        cur.fetchone.return_value = None
        with self.assertRaises(ValueError):
            store.prepare(job)


class ConcurrencyTest(unittest.TestCase):
    def test_lock_is_inherited_by_reviewer_after_parent_death(self):
        self.assertTrue(hasattr(a, 'guard'), 'inherited lock guard missing')
        import subprocess
        import sys
        import time
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            lock = root / 'lock'
            ready = root / 'ready'
            release = root / 'release'
            fake = root / 'reviewer.py'
            fake.write_text('import sys,time,pathlib\n'
                            'pathlib.Path(sys.argv[1]).write_text("ready")\n'
                            'while not pathlib.Path(sys.argv[2]).exists(): time.sleep(.02)\n')
            code = ('import auto_review as a,subprocess,sys\n'
                    'from pathlib import Path\n'
                    'with a.guard(Path(sys.argv[1])) as fd:\n'
                    ' subprocess.run([sys.executable,"-B",sys.argv[2],sys.argv[3],sys.argv[4]],pass_fds=(fd,))\n')
            parent = subprocess.Popen([sys.executable, '-B', '-c', code, str(lock), str(fake),
                                       str(ready), str(release)])
            try:
                for _ in range(150):
                    if ready.exists():
                        break
                    time.sleep(.02)
                self.assertTrue(ready.exists())
                parent.kill()
                parent.wait(timeout=5)
                with a.guard(lock) as fd:
                    self.assertIsNone(fd, 'live reviewer lost parent lock')
                release.touch()
                for _ in range(150):
                    with a.guard(lock) as fd:
                        if fd is not None:
                            break
                    time.sleep(.02)
                self.assertIsNotNone(fd)
            finally:
                release.touch()
                if parent.poll() is None:
                    parent.kill()
                    parent.wait(timeout=5)


class WiringTest(unittest.TestCase):
    def test_database_discovery_and_visual_child_wiring(self):
        self.assertTrue(hasattr(a.Store, 'snapshots'), 'material SQL discovery missing')
        self.assertTrue(hasattr(a, 'run_review'), 'visual reviewer wiring missing')
        from unittest.mock import MagicMock, patch
        conn = MagicMock()
        cur = conn.cursor.return_value.__enter__.return_value
        cur.fetchall.return_value = [(json.dumps({'id': 'trade', 'status': 'OPEN'}),)]
        store = a.Store(conn)
        self.assertEqual(store.snapshots(), [{'id': 'trade', 'status': 'OPEN'}])
        sql = cur.execute.call_args.args[0]
        for token in ('executions', 'ledger_entries', 'notes', 'trade_rule_violations',
                      "BingX Futures", "german", 'deleted_at IS NULL', 'day_date'):
            self.assertIn(token, sql)
        with tempfile.TemporaryDirectory() as tmp, patch.object(a.subprocess, 'run') as run:
            run.return_value.returncode = 0
            job = {'id': 'job', 'trade_id': 'trade'}
            self.assertEqual(a.run_review(job, 99, Path(tmp)), 0)
            argv = run.call_args.args[0]
            self.assertTrue(argv[2].endswith('bingx_review.py'))
            self.assertIn('--capture', argv)
            self.assertIn('--force', argv)
            self.assertEqual(argv[argv.index('--trade')+1], 'trade')
            self.assertEqual(argv[argv.index('--running-review-id')+1], 'job')
            self.assertEqual(run.call_args.kwargs['pass_fds'], (99,))


class WrapperTest(unittest.TestCase):
    def test_primary_bingx_failure_stops_analysis_and_worker_failure_is_nonzero(self):
        import os
        import shutil
        import subprocess
        import sys
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'journal/importers').mkdir(parents=True)
            (root / 'journal/review').mkdir()
            wrapper = root / 'journal/importers/run_mexc_sync.sh'
            shutil.copyfile(Path(__file__).parents[1] / 'importers/run_mexc_sync.sh', wrapper)
            shutil.copyfile(Path(__file__).parents[1] / 'importers/sync_deadline.py', wrapper.with_name('sync_deadline.py'))
            marker = root / 'calls'
            importer = root / 'journal/importers/bingx_api_sync.py'
            worker = root / 'journal/review/auto_review.py'
            importer.write_text('import sys,pathlib\n'
                                'pathlib.Path("'+str(marker)+'").write_text("import")\n'
                                'print("secret signed URL")\nsys.exit(7)\n')
            worker.write_text('import pathlib,sys\n'
                              'p=pathlib.Path("'+str(marker)+'")\n'
                              'p.write_text(p.read_text()+" review")\n'
                              'print("secret worker URL")\nsys.exit(9)\n')
            env = dict(os.environ, JOURNAL_PYTHON=sys.executable)
            result = subprocess.run(['/bin/bash', str(wrapper)], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 7)
            self.assertEqual(marker.read_text(), 'import')
            self.assertNotIn('secret', result.stdout+result.stderr)
            importer.write_text(importer.read_text().replace('sys.exit(7)', 'sys.exit(0)'))
            result = subprocess.run(['/bin/bash', str(wrapper)], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 9)
            self.assertEqual(marker.read_text(), 'import review')
            self.assertNotIn('secret', result.stdout+result.stderr)
            worker.write_text('')
            result = subprocess.run(['/bin/bash', str(wrapper)], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0)
            self.assertEqual(result.stdout+result.stderr, '')


class CliTest(unittest.TestCase):
    def test_explicit_seed_reports_busy_instead_of_silently_losing_request(self):
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / 'state.sqlite'
            with a.guard(Path(str(state) + '.lock')):
                self.assertEqual(a.main(['--state', str(state)]), 0)
                self.assertEqual(a.main(['--state', str(state), '--enqueue-existing',
                                         '00000000-0000-0000-0000-000000000001']), 75)

    def test_baseline_then_meaningful_event_then_unchanged_is_quiet(self):
        self.assertTrue(hasattr(a, 'main'), 'recurring CLI missing')
        import contextlib
        import io
        import types
        from unittest.mock import MagicMock, patch
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / 'state.sqlite'
            conn = MagicMock()
            pg = types.SimpleNamespace(connect=MagicMock(return_value=conn))
            env = types.SimpleNamespace(env=lambda: None)
            snap = {'id': 'trade', 'status': 'OPEN'}
            store = MagicMock()
            store.snapshots.side_effect = lambda: [dict(snap)]
            store.receipt.return_value = False
            def child(*args):
                store.receipt.return_value = True
                return 0
            with patch.dict('sys.modules', {'psycopg': pg, 'ai_review': env}), \
                 patch.dict('os.environ', {'DATABASE_URL': 'offline-fixture'}), \
                 patch.object(a, 'Store', return_value=store), patch.object(a, 'run_review', side_effect=child) as run:
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    self.assertEqual(a.main(['--state', str(state)]), 0)
                self.assertEqual(output.getvalue(), '')
                self.assertFalse(run.called)
                snap['status'] = 'CLOSED'
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    self.assertEqual(a.main(['--state', str(state)]), 0)
                self.assertIn('done=1', output.getvalue())
                self.assertEqual(run.call_count, 1)
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    self.assertEqual(a.main(['--state', str(state)]), 0)
                self.assertEqual(output.getvalue(), '')
                self.assertEqual(run.call_count, 1)
                self.assertTrue(pg.connect.call_args.kwargs['autocommit'])


if __name__ == '__main__':
    unittest.main()
