import unittest
import copy
import json
import tempfile
from pathlib import Path
from contextlib import ExitStack
from unittest.mock import patch


class TransactionDB:
    """Offline transaction state, not a PostgreSQL SQL engine."""
    def __init__(self):
        self.state = 'IDLE'
        self.durable = {'chart': False, 'status': 'running', 'body': None,
                        'findings': {'auto_source': 'bingx-auto-v1',
                                     'auto_fingerprint': 'digest', 'auto_attempt': 1}, 'calls': []}
        self.pending = None
        self.commits = []
        self.fail_call_insert = False
        self.fail_chart = False
        self.fail_final_commit = False
        self.row = None

    def __enter__(self):
        return self

    def __exit__(self, kind, value, tb):
        if kind:
            self.pending = None
            self.state = 'IDLE'
        else:
            self.commit()

    def cursor(self):
        from contextlib import nullcontext
        return nullcontext(self)

    def execute(self, sql, params=()):
        if self.state == 'IDLE':
            self.pending = copy.deepcopy(self.durable)
            self.state = 'INTRANS'
        self.row = None
        if sql.startswith('INSERT INTO attachments'):
            if self.fail_chart:
                raise RuntimeError('chart write failed')
            self.pending['chart'] = True
        elif sql.strip().startswith('UPDATE ai_reviews'):
            status, body, payload, rid, tid = params
            if (rid, tid, self.pending['status']) == ('review', 'trade', 'running'):
                self.pending.update(status=status, body=body)
                self.pending['findings'].update(json.loads(payload))
                self.row = ('review',)
        elif sql.strip().startswith('INSERT INTO llm_calls'):
            if self.fail_call_insert:
                raise RuntimeError('llm insert failed')
            self.pending['calls'].append(params)

    def fetchone(self):
        return self.row

    def commit(self):
        if self.pending is not None:
            if self.fail_final_commit and self.pending['calls']:
                raise RuntimeError('final commit failed')
            self.durable = self.pending
            self.commits.append(copy.deepcopy(self.durable))
            self.pending = None
        self.state = 'IDLE'

import importlib.util
import sys
import types
from unittest.mock import MagicMock
# Offline unit adapter: real PostgreSQL is deliberately unavailable in these tests.
if importlib.util.find_spec('psycopg') is None:
    def forbidden_connect(*args, **kwargs):
        raise AssertionError('No real database connections in unit tests')
    sys.modules['psycopg'] = types.SimpleNamespace(connect=forbidden_connect)
import bingx_review as b

class ReviewTransactionTest(unittest.TestCase):
    def run_review(self, db, model):
        def context(cur, tid):
            cur.execute('SELECT context')
            return {'title': 'offline trade'}, 'offline prompt'

        with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
            charts = Path(tmp)
            (charts / 'trade.png').write_bytes(b'offline image bytes')
            stack.enter_context(patch.dict('os.environ', {'DATABASE_URL': 'offline-fixture'}, clear=True))
            stack.enter_context(patch.object(b.psycopg, 'connect', return_value=db))
            stack.enter_context(patch.object(b, 'context', side_effect=context))
            stack.enter_context(patch.object(b, 'chart_source_label', return_value='offline label'))
            stack.enter_context(patch.object(b.ap, 'save_chart',
                                           side_effect=lambda cur, *args: cur.execute('INSERT INTO attachments')))
            call = stack.enter_context(patch.object(b.ar, 'call_codex', side_effect=model))
            result = b.review('trade', charts, running_review_id='review')
            return result, call.call_count

    def model_result(self, ok=True):
        return {'ok': ok, 'text': 'offline result\n{"tags":[],"auto_source":"forged"}',
                'ms': 1, 'error': None if ok else 'offline failure'}

    def test_model_wait_is_idle_after_chart_preparation_commits(self):
        db = TransactionDB()
        def model(*args, **kwargs):
            self.assertEqual(db.state, 'IDLE', 'model wait holds PostgreSQL transaction')
            self.assertTrue(db.durable['chart'], 'chart must commit before inference')
            self.assertEqual(db.durable['status'], 'running')
            self.assertEqual(db.durable['calls'], [])
            return self.model_result()
        result, calls = self.run_review(db, model)
        self.assertTrue(result['ok'])
        self.assertEqual(calls, 1)
        self.assertEqual([s['status'] for s in db.commits], ['running', 'done'])
        self.assertEqual(len(db.commits[-1]['calls']), 1)
        self.assertEqual(db.durable['findings']['auto_source'], 'bingx-auto-v1')
        self.assertEqual(db.durable['findings']['auto_fingerprint'], 'digest')
        self.assertEqual(db.durable['findings']['auto_attempt'], 1)


    def test_llm_insert_or_final_commit_failure_rolls_back_completion(self):
        for failure in ('fail_call_insert', 'fail_final_commit'):
            with self.subTest(failure=failure):
                db = TransactionDB()
                setattr(db, failure, True)
                original = copy.deepcopy(db.durable['findings'])
                with self.assertRaisesRegex(RuntimeError, 'failed'):
                    self.run_review(db, lambda *args, **kwargs: self.model_result())
                self.assertTrue(db.durable['chart'])
                self.assertEqual(db.durable['status'], 'running')
                self.assertIsNone(db.durable['body'])
                self.assertEqual(db.durable['calls'], [])
                self.assertEqual(db.durable['findings'], original)

    def test_model_error_commits_failed_row_with_error_call_and_auto_metadata(self):
        db = TransactionDB()
        original = copy.deepcopy(db.durable['findings'])
        result, calls = self.run_review(db, lambda *args, **kwargs: self.model_result(False))
        self.assertFalse(result['ok'])
        self.assertEqual(db.durable['status'], 'failed')
        self.assertIsNone(db.durable['body'])
        self.assertEqual(calls, 1)
        self.assertEqual(len(db.durable['calls']), 1)
        self.assertEqual(db.durable['calls'][0][-3], 'error')
        for key, value in original.items():
            self.assertEqual(db.durable['findings'][key], value)

    def test_model_exception_leaves_prepared_chart_and_running_metadata(self):
        db = TransactionDB()
        original = copy.deepcopy(db.durable['findings'])
        def model(*args, **kwargs):
            self.assertEqual(db.state, 'IDLE')
            raise RuntimeError('model raised')
        with self.assertRaisesRegex(RuntimeError, 'model raised'):
            self.run_review(db, model)
        self.assertTrue(db.durable['chart'])
        self.assertEqual(db.durable['status'], 'running')
        self.assertEqual(db.durable['findings'], original)
        self.assertEqual(db.durable['calls'], [])

    def test_chart_failure_does_not_invoke_model_or_commit_result(self):
        db = TransactionDB()
        db.fail_chart = True
        model = MagicMock()
        with self.assertRaisesRegex(RuntimeError, 'chart write failed'):
            self.run_review(db, model)
        model.assert_not_called()
        self.assertFalse(db.durable['chart'])
        self.assertEqual(db.durable['status'], 'running')
        self.assertEqual(db.commits, [])


class SingleReviewTest(unittest.TestCase):

    def test_single_scope_filters_exact_id_without_closed_only_filter(self):
        cur=MagicMock();cur.fetchall.return_value=[('trade',155,'BULLA','OPEN')]
        rows=b.select_positions(cur,'trade')
        sql,params=cur.execute.call_args.args
        self.assertIn('t.id=%s',sql)
        self.assertEqual(params,('trade',))
        self.assertNotIn("t.status='CLOSED'",sql)
        self.assertEqual(len(rows),1)

    def test_running_row_is_completed_in_place_without_delete(self):
        cur=MagicMock();cur.fetchone.return_value=('review',)
        rid=b.store_review(cur,'trade','done','result',{},'review')
        sql,params=cur.execute.call_args.args
        self.assertTrue(sql.strip().startswith('UPDATE ai_reviews'))
        self.assertIn("status='running'",sql)
        self.assertEqual(params[-2:],('review','trade'))
        self.assertEqual(rid,'review')

    def test_running_completion_preserves_durable_automatic_metadata(self):
        cur=MagicMock();cur.fetchone.return_value=('review',)
        b.store_review(cur,'trade','done','result',{'tags': []},'review')
        sql,params=cur.execute.call_args.args
        self.assertIn("coalesce(findings,'{}'::jsonb) || %s::jsonb",sql)
        self.assertEqual(params[-2:],('review','trade'))

    def test_running_completion_cannot_replace_queue_metadata_from_model_json(self):
        import json
        cur=MagicMock();cur.fetchone.return_value=('review',)
        b.store_review(cur,'trade','done','result',{'auto_source':'forged','tags':['ok']},'review')
        payload=json.loads(cur.execute.call_args.args[1][2])
        self.assertNotIn('auto_source',payload)
        self.assertEqual(payload['tags'],['ok'])

    def test_unrelated_or_completed_running_id_is_rejected(self):
        cur=MagicMock();cur.fetchone.return_value=None
        with self.assertRaisesRegex(ValueError,'running'):
            b.store_review(cur,'trade','done','result',{},'wrong-review')


if __name__=='__main__':unittest.main()
