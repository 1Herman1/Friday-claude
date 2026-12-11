"""Synthetic offline recovery/identity regressions; no external resources."""
import copy
import hashlib
import json
import unittest
from decimal import Decimal
from unittest.mock import patch

import bingx_api_sync as b


def order():
    return dict(orderId='1', symbol='BTC-USDT', side='BUY', positionSide='LONG',
                positionID='p1', executedQty='3', avgPrice='15', commission='-0.03',
                profit='0', updateTime=100000, type='LIMIT')


def details():
    return [dict(orderId='1', symbol='BTC-USDT', side='BUY', positionSide='LONG',
                 positionID='p1', volume=q, price=p, commission=c,
                 filledTm=t, type='LIMIT')
            for q, p, c, t in [('1', '14', '-0.01', '2026-11-01T00:00:00.000Z'),
                                ('2', '15.5', '-0.02', '2026-11-01T00:00:01.000Z')]]


def archived(payload=None):
    payload = payload if payload is not None else dict(order(), _fills=details())
    digest = hashlib.sha256(json.dumps(payload, ensure_ascii=False,
                                      sort_keys=True, default=str).encode()).hexdigest()
    return ('1', payload, digest)


def quantized_live():
    """Synthetic live-schema shape, NOT captured API/financial records."""
    current = dict(order(), symbol='SYNTH-USDT', executedQty='6680.9',
                   avgPrice='0.07484', commission='-0.100000')
    rows = [dict(orderId='1', symbol='SYNTH-USDT', side='BUY', positionSide='LONG',
                 currency='USDT', volume=q, price='0.07484', commission=c,
                 filledTm='2026-11-01T00:00:0%d.000Z' % i, type='LIMIT')
            for i, (q, c) in enumerate([('1258.0', '-0.018830'),
                                       ('5422.8', '-0.081168'), ('0.1', '-0.000001')])]
    return current, rows


class RecoveryTest(unittest.TestCase):
    def test_live_usdt_quantization_preserves_exact_fees_and_source(self):
        current, rows = quantized_live()
        original = copy.deepcopy((current, rows))
        actual = b.detailed_fills([current], rows)
        self.assertEqual([x['fee'] for x in actual],
                         [Decimal('0.018830'), Decimal('0.081168'), Decimal('0.000001')])
        self.assertEqual(sum(x['qty'] for x in actual), Decimal('6680.9'))
        self.assertEqual(sum(x['fee'] for x in actual), Decimal('0.099999'))
        self.assertEqual((current, rows), original)
        self.assertTrue(all('positionID' not in row for row in rows))
        self.assertTrue(all(x['o']['_fills'] == rows for x in actual))

    def test_live_fee_bound_depends_on_fill_count_and_is_inclusive(self):
        for count in (1, 2, 3, 5):
            for sign in (-1, 1):
                current, template = quantized_live()
                rows = [dict(template[0], volume='1', commission='-0.010000',
                             filledTm='2026-11-01T00:00:%02d.000Z' % i)
                        for i in range(count)]
                total = Decimal('-0.010000') * count
                bound = Decimal('0.000001') * (count - 1)
                current.update(executedQty=str(count), commission=str(total + sign * bound))
                with self.subTest(count=count, sign=sign, edge='inclusive'):
                    self.assertEqual(len(b.detailed_fills([current], rows)), count)
                current['commission'] = str(total + sign * (bound + Decimal('0.000001')))
                with self.subTest(count=count, sign=sign, edge='outside'):
                    with self.assertRaisesRegex(ValueError, 'coverage'):
                        b.detailed_fills([current], rows)

    def test_live_fee_precision_is_value_based_not_trailing_zero_format(self):
        current, rows = quantized_live()
        previous = b.detailed_fills([current], rows)
        previous[1]['external_id'] = 'order:1:fill:original:7'
        changed = copy.deepcopy(rows)
        current['commission'] += '0000'
        for row in changed:
            row['commission'] += '0000'
            row['volume'] += '00'
            row['price'] += '00'
        actual = b.detailed_fills([current], changed[::-1], existing=previous)
        self.assertEqual([x['external_id'] for x in actual],
                         [x['external_id'] for x in previous])
        self.assertEqual([x['fee'] for x in actual], [x['fee'] for x in previous])
        bad = copy.deepcopy(previous)
        bad[0]['fee'] += Decimal('0.000001')
        with self.assertRaisesRegex(ValueError, 'coverage'):
            b.detailed_fills([current], changed, existing=bad)

    def test_quantized_two_poll_archive_recovers_exact_fees_and_aliases(self):
        import contextlib
        import io
        import os
        import sys
        import types

        current, rows = quantized_live()
        source = copy.deepcopy((current, rows))
        previous = b.detailed_fills([current], rows)
        previous[1]['external_id'] = 'order:1:fill:original:7'
        calls = []
        cache = []
        stored = previous

        class Cursor:
            rowcount = 0
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def execute(self, sql, params=None):
                self.sql = sql
                calls.append((sql, params))
            def fetchall(self):
                if 'FROM accounts' in self.sql: return [('acc1', 'org1')]
                if 'FROM raw_records' in self.sql: return cache
                if 'FROM executions' in self.sql:
                    return [tuple(x[k] for k in ('external_id', 'sym', 'side', 'pside',
                                                 'price', 'qty', 'fee', 'when')) for x in stored]
                raise AssertionError(self.sql)
            def fetchone(self):
                if 'SELECT id FROM venues' in self.sql: return ('venue',)
                if 'SELECT id, organization_id FROM accounts' in self.sql: return ('acc1', 'org1')
                if 'INSERT INTO import_jobs' in self.sql: return ('job',)
                if 'INSERT INTO instruments' in self.sql: return ('inst',)
                if 'INSERT INTO raw_records' in self.sql: return ('raw', False)
                if 'SELECT max(finished_at)' in self.sql: return (None,)
                raise AssertionError(self.sql)

        class Connection:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def cursor(self): return Cursor()
            def commit(self): pass

        def poll(live):
            calls.clear()
            fake_core = types.ModuleType('core.rebuild')
            fake_core.rebuild = unittest.mock.Mock(return_value={'trades': 1})
            stdout = io.StringIO()
            with patch.object(b, 'load_env'), \
                 patch.dict(os.environ, {'BINGX_API_KEY': 'offline', 'DATABASE_URL': 'offline'}), \
                 patch.dict(sys.modules, {'psycopg': types.SimpleNamespace(connect=lambda *a, **k: Connection()),
                                          'core.rebuild': fake_core}), \
                 patch.object(sys, 'argv', ['bingx_api_sync.py', '--days', '89']), \
                 patch.object(b, 'fetch_orders', return_value=[current]), \
                 patch.object(b, 'fetch_fill_details', return_value=live), \
                 patch.object(b, 'fetch_funding', return_value=[]), \
                 patch.object(b, 'private', return_value=[]), contextlib.redirect_stdout(stdout):
                b.main()
            self.assertEqual(json.loads(stdout.getvalue())['fetched_orders'], 1)
            return [params for sql, params in calls if 'INSERT INTO executions' in sql]

        first = poll(rows)
        self.assertEqual(len(first), 3)
        self.assertEqual([x[3] for x in first], [x['external_id'] for x in previous])
        self.assertEqual([x[10] for x in first],
                         [Decimal('0.018830'), Decimal('0.081168'), Decimal('0.000001')])
        raw = [params for sql, params in calls if 'INSERT INTO raw_records' in sql
               and params[2] == 'api:bingx_orders']
        self.assertEqual(len(raw), 3)
        self.assertTrue(all(x == raw[0] for x in raw))
        org, acc, stream, oid, encoded, digest, _, _ = raw[0]
        payload = json.loads(encoded)
        self.assertEqual((org, acc, stream, oid), ('org1', 'acc1', 'api:bingx_orders', '1'))
        self.assertEqual(hashlib.sha256(encoded.encode()).hexdigest(), digest)
        self.assertEqual(payload, dict(current, _fills=rows))
        self.assertEqual(payload['commission'], '-0.100000')
        self.assertEqual(sum(Decimal(x['commission']) for x in payload['_fills']), Decimal('-0.099999'))
        cache = [(oid, payload, digest)]
        stored = [dict(external_id=x[3], sym=current['symbol'], side=x[4], pside=x[5],
                       price=x[6], qty=x[7], fee=x[10], when=x[15]) for x in first]
        second = poll([])
        self.assertEqual(second, first)
        for sql, params in calls:
            if 'FROM raw_records' in sql:
                self.assertIn('account_id = %s AND organization_id = %s', sql)
                self.assertEqual(params, ('acc1', 'org1', ['1']))
            if sql.lstrip().startswith('SELECT e.external_id'):
                self.assertIn('e.account_id = %s AND e.organization_id = %s', sql)
                self.assertEqual(params, ('acc1', 'org1', ['1']))
        self.assertEqual((current, rows), source)

        changed_summary = dict(payload, commission='-0.099999')
        outside = copy.deepcopy(payload)
        outside['_fills'][0]['commission'] = '-0.018827'
        controls = [([(oid, payload, '0' * 64)], []),
                    ([archived(changed_summary)], []),
                    ([archived(outside)], []),
                    (cache, rows[:1])]
        for rejected, live in controls:
            with self.subTest(control=(rejected, live)):
                cache = rejected
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    poll(live)
                self.assertFalse(any('INSERT ' in sql or 'UPDATE ' in sql for sql, _ in calls))
        # Even a one-quantum current order-summary drift remains forbidden.
        cache = [(oid, payload, digest)]
        current['commission'] = '-0.099999'
        with self.assertRaisesRegex(ValueError, 'archive commission mismatch'):
            poll([])
        self.assertFalse(any('INSERT ' in sql or 'UPDATE ' in sql for sql, _ in calls))

    def test_live_fee_policy_rejects_ineligible_mismatches(self):
        mutations = [('currency', None), ('currency', 'USDC'), ('currency', 'usdt'),
                     ('commission', None), ('commission', 'NaN'),
                     ('commission', '-0.0188301'), ('volume', '1258.000001'),
                     ('symbol', 'OTHER-USDT'), ('side', 'SELL'),
                     ('positionSide', 'SHORT'), ('positionID', 'wrong'),
                     ('orderId', '2')]
        for field, value in mutations:
            current, rows = quantized_live()
            if value is None:
                del rows[0][field]
            else:
                rows[0][field] = value
            with self.subTest(field=field, value=value):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.detailed_fills([current], rows)
        for value in (None, 'NaN', '-0.1000001', '-0.200000'):
            current, rows = quantized_live()
            if value is None:
                del current['commission']
            else:
                current['commission'] = value
            with self.subTest(order_commission=value):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.detailed_fills([current], rows)
        current, rows = quantized_live()
        for row in rows:
            del row['currency']
        with self.assertRaisesRegex(ValueError, 'coverage'):
            b.detailed_fills([current], rows)
        current['commission'] = '-0.099999'
        self.assertEqual(len(b.detailed_fills([current], rows)), 3)

    def test_positive_fill_commission_preserves_original_signed_credit(self):
        current, rows = quantized_live()
        for row in rows:
            row['commission'] = str(-Decimal(row['commission']))
        current['commission'] = '0.100000'
        original = copy.deepcopy((current, rows))
        actual = b.detailed_fills([current], rows)
        self.assertEqual([x['fee'] for x in actual],
                         [Decimal('-0.018830'), Decimal('-0.081168'), Decimal('-0.000001')])
        self.assertEqual(b.fills([current])[0]['fee'], Decimal('-0.100000'))
        self.assertEqual((current, rows), original)

    def setUp(self):
        import tempfile
        from pathlib import Path
        self.state = tempfile.TemporaryDirectory()
        self.addCleanup(self.state.cleanup)
        root = patch.object(b, 'ROOT', Path(self.state.name))
        root.start()
        self.addCleanup(root.stop)

    def test_concurrent_main_is_busy_through_fetch_preflight_and_write(self):
        import subprocess
        import sys
        child = ("import pathlib, sys; import bingx_api_sync as b; "
                 "b.ROOT=pathlib.Path(sys.argv[1]); "
                 "b.load_env=lambda: (_ for _ in ()).throw(RuntimeError('unlocked import')); "
                 "sys.argv=['bingx_api_sync.py','--dry-run']; b.main()")
        phases = []
        def probe(phase):
            result = subprocess.run([sys.executable, '-B', '-c', child, str(b.ROOT)],
                                    capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 75, result.stderr)
            self.assertEqual(result.stdout, '')
            self.assertIn('busy', result.stderr.lower())
            phases.append(phase)
        self._run_full_main(phase_probe=probe)
        self.assertIn('fetch', phases)
        self.assertIn('preflight', phases)
        self.assertIn('write', phases)
        self.assertTrue((b.ROOT / 'journal/data/bingx-import.lock').is_file())

    def test_lock_releases_after_exception_and_success_without_replacing_inode(self):
        import contextlib
        import io
        import subprocess
        import sys
        child = ("import pathlib, sys; import bingx_api_sync as b; "
                 "b.ROOT=pathlib.Path(sys.argv[1]); "
                 "b.run_import=lambda args: None; "
                 "sys.argv=['bingx_api_sync.py','--dry-run']; b.main()")
        stdout = io.StringIO()
        inode = None
        for failure in (RuntimeError('offline fetch failure'), SystemExit(9), None):
            with patch.object(sys, 'argv', ['bingx_api_sync.py', '--dry-run']), \
                 patch.object(b, 'run_import', side_effect=failure), \
                 contextlib.redirect_stdout(stdout):
                if failure is None:
                    b.main()
                else:
                    with self.assertRaises(type(failure)):
                        b.main()
            path = b.ROOT / 'journal/data/bingx-import.lock'
            if inode is None:
                inode = path.stat().st_ino
            self.assertEqual(path.stat().st_ino, inode)
            result = subprocess.run([sys.executable, '-B', '-c', child, str(b.ROOT)],
                                    capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, '')
            self.assertEqual(path.stat().st_ino, inode)
        self.assertEqual(stdout.getvalue(), '')

    def test_real_fill_shape_without_position_id_preserves_payload_and_economics(self):
        rows = [dict(amount='14', clientOrderID='', commission=c, currency='USDT',
                     filledTime=1793491200000, filledTm=t, liquidatedMarginRatio='0',
                     liquidatedPrice='0', onlyOnePosition=False, orderId='1',
                     positionSide='LONG', price=p, side='BUY', symbol='BTC-USDT',
                     triggerOrderId='0', type='LIMIT', volume=q)
                for q, p, c, t in [('1', '14', '-0.01', '2026-11-01T00:00:00.000Z'),
                                    ('2', '15.5', '-0.02', '2026-11-01T00:00:01.000Z')]]
        original = copy.deepcopy(rows)
        actual = b.detailed_fills([order()], rows)
        self.assertEqual(rows, original)
        self.assertEqual([x['qty'] for x in actual], [Decimal('1'), Decimal('2')])
        self.assertEqual([x['price'] for x in actual], [Decimal('14'), Decimal('15.5')])
        self.assertTrue(all(x['o']['_fills'] == original for x in actual))
        self.assertTrue(all('positionID' not in row for row in rows))
        recovered = b.restore_missing_fills([order()], [],
                                          [archived(dict(order(), _fills=rows))])
        self.assertEqual(recovered, original)
        for value in ('wrong', None, ''):
            bad = copy.deepcopy(rows)
            bad[0]['positionID'] = value
            with self.subTest(positionID=value):
                with self.assertRaisesRegex(ValueError, 'positionID mismatch'):
                    b.detailed_fills([order()], bad)

    def test_missing_complete_order_uses_verified_archive(self):
        cached = archived()
        original = copy.deepcopy(cached)
        merged = b.restore_missing_fills([order()], [], [cached])
        self.assertEqual(merged, details())
        self.assertEqual(cached, original)
        self.assertEqual(len(b.detailed_fills([order()], merged)), 2)

    def test_fill_validation_is_fail_closed(self):
        mutations = [('symbol', 'ETH-USDT'), ('side', 'SELL'),
                     ('positionSide', 'SHORT'), ('positionID', 'other'),
                     ('volume', '-1'), ('volume', 'NaN'), ('price', '0'),
                     ('price', 'Infinity'), ('commission', 'NaN'),
                     ('commission', '-0.02'), ('filledTm', '2026-11-01T00:00:00')]
        for field, value in mutations:
            with self.subTest(field=field, value=value):
                rows = details()
                rows[0][field] = value
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.detailed_fills([order()], rows)

    def test_cache_integrity_missing_ambiguity_and_partial_live_reject(self):
        good = archived()
        bad_hash = (good[0], good[1], '0' * 64)
        variants = [[], [bad_hash], [good, good],
                    [archived(dict(order(), symbol='ETH-USDT', _fills=details()))],
                    [archived(dict(order(), commission='-0.04', _fills=details()))],
                    [archived(dict(order(), _fills=[]))]]
        for cached in variants:
            with self.subTest(cached=cached):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.restore_missing_fills([order()], [], cached)
        with self.assertRaisesRegex(ValueError, 'coverage'):
            b.restore_missing_fills([order()], details()[:1], [good])

    def test_persisted_aliases_survive_format_and_irrelevant_changes(self):
        previous = b.detailed_fills([order()], details())
        previous[1]['external_id'] = 'order:1:fill:original-full-json-hash:1'
        changed = details()
        for row in changed:
            row['price'] += '0' if '.' in row['price'] else '.0'
            row['volume'] += '.0'
            row['commission'] += '0'
            row['ignoredNewField'] = 'new exchange metadata'
        actual = b.detailed_fills([order()], changed[::-1], existing=previous)
        self.assertEqual([x['external_id'] for x in actual],
                         [x['external_id'] for x in previous])

    def test_main_dry_run_reads_scoped_archive_without_mutation(self):
        import contextlib
        import io
        import os
        import sys
        import types
        calls = []

        class Cursor:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def execute(self, sql, params=None):
                calls.append((sql, params))
                self.sql = sql
                if not sql.lstrip().startswith(('SELECT', 'SET TRANSACTION READ ONLY')):
                    raise AssertionError('dry-run attempted mutation: ' + sql)
            def fetchall(self):
                if 'FROM accounts' in self.sql:
                    return [('acc1', 'org1')]
                if 'FROM raw_records' in self.sql:
                    return [archived()]
                if 'FROM executions' in self.sql:
                    return []
                raise AssertionError(self.sql)

        class Connection:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def cursor(self): return Cursor()

        fake_db = types.SimpleNamespace(connect=lambda *a, **k: Connection())
        stdout = io.StringIO()
        with patch.object(b, 'load_env'), \
             patch.dict(os.environ, {'BINGX_API_KEY': 'offline', 'DATABASE_URL': 'offline'}), \
             patch.dict(sys.modules, {'psycopg': fake_db}), \
             patch.object(sys, 'argv', ['bingx_api_sync.py', '--days', '89', '--dry-run']), \
             patch.object(b, 'fetch_orders', return_value=[order()]), \
             patch.object(b, 'fetch_fill_details', return_value=[]), \
             patch.object(b, 'fetch_funding', return_value=[]), \
             patch.object(b, 'private', return_value=[]), contextlib.redirect_stdout(stdout):
            b.main()
        self.assertEqual(json.loads(stdout.getvalue())['fills'], 2)
        cache_calls = [(sql, params) for sql, params in calls if 'FROM raw_records' in sql]
        self.assertEqual(len(cache_calls), 1)
        sql, params = cache_calls[0]
        self.assertIn('account_id = %s', sql)
        self.assertIn('organization_id = %s', sql)
        self.assertIn("stream = 'api:bingx_orders'", sql)
        self.assertEqual(params, ('acc1', 'org1', ['1']))

    def test_identical_executions_retain_multiplicity_and_all_aliases(self):
        rows = [details()[0], copy.deepcopy(details()[0])]
        current = dict(order(), executedQty='2', commission='-0.02')
        previous = b.detailed_fills([current], rows)
        self.assertEqual(len({x['external_id'] for x in previous}), 2)
        previous[1]['external_id'] = 'order:1:fill:legacy:7'
        changed = copy.deepcopy(rows)
        changed[0]['price'] = '14.0000'
        changed[1]['ignored'] = True
        actual = b.detailed_fills([current], changed, existing=previous)
        self.assertEqual({x['external_id'] for x in actual},
                         {x['external_id'] for x in previous})
        self.assertEqual(sum(x['qty'] for x in actual), Decimal('2'))

    def test_unmatched_or_excess_persisted_executions_block_import(self):
        previous = b.detailed_fills([order()], details())
        extra = dict(previous[0], external_id='order:1:fill:duplicate:1')
        variants = [previous + [extra], previous + [previous[0]],
                    [dict(previous[0], price=Decimal('99'))]]
        for existing in variants:
            with self.subTest(existing=existing):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.detailed_fills([order()], details(), existing=existing)

    def test_legacy_alias_need_not_belong_to_current_first_fill(self):
        previous = b.detailed_fills([order()], details())
        previous[0]['external_id'], previous[1]['external_id'] = (
            previous[1]['external_id'], previous[0]['external_id'])
        actual = b.detailed_fills([order()], details(), existing=previous)
        self.assertEqual([x['external_id'] for x in actual],
                         [x['external_id'] for x in previous])

    def test_extra_details_duplicate_orders_and_bad_order_numeric_reject(self):
        for orders, rows in [([order()], details() + [dict(details()[0], orderId='2')]),
                             ([order(), order()], details()),
                             ([dict(order(), executedQty='NaN')], details()),
                             ([dict(order(), profit='Infinity')], details())]:
            with self.subTest(orders=orders):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.detailed_fills(orders, rows)

    def test_live_and_archived_complete_orders_merge_without_averaging(self):
        second = dict(order(), orderId='2')
        live = [dict(row, orderId='2') for row in details()]
        result = b.restore_missing_fills([order(), second], live, [archived()])
        actual = b.detailed_fills([order(), second], result)
        self.assertEqual(len(actual), 4)
        self.assertEqual(sorted(x['price'] for x in actual),
                         [Decimal('14'), Decimal('14'), Decimal('15.5'), Decimal('15.5')])

    def test_account_ambiguity_fails_before_cache_lookup(self):
        class Cursor:
            def execute(self, sql, params):
                self.assert_sql = sql
            def fetchall(self): return [('a', 'o'), ('b', 'p')]
        with self.assertRaisesRegex(ValueError, 'ambiguous account'):
            b.prepare_fills(Cursor(), [order()], [])

    def test_alias_query_is_account_org_scoped_and_preserves_ids(self):
        previous = b.detailed_fills([order()], details())
        previous[1]['external_id'] = 'order:1:fill:persisted:1'
        calls = []
        class Cursor:
            def execute(self, sql, params):
                calls.append((sql, params))
                self.sql = sql
            def fetchall(self):
                if 'FROM accounts' in self.sql: return [('acc1', 'org1')]
                return [tuple(row[k] for k in ('external_id', 'sym', 'side', 'pside',
                                              'price', 'qty', 'fee', 'when')) for row in previous]
        actual, scope = b.prepare_fills(Cursor(), [order()], details())
        self.assertEqual(scope, ('acc1', 'org1'))
        self.assertEqual([x['external_id'] for x in actual],
                         [x['external_id'] for x in previous])
        self.assertIn('e.account_id = %s AND e.organization_id = %s', calls[-1][0])
        self.assertEqual(calls[-1][1], ('acc1', 'org1', ['1']))
        self.assertFalse(any('FROM raw_records' in sql for sql, _ in calls))

    def _run_full_main(self, writer_account=('acc1', 'org1'), cache=None, live=None,
                       reject_writes=False, phase_probe=None):
        import contextlib
        import io
        import os
        import sys
        import types
        calls = []
        commits = []
        previous = b.detailed_fills([order()], details())
        previous[1]['external_id'] = 'order:1:fill:original:1'
        class Cursor:
            rowcount = 0
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def execute(self, sql, params=None):
                self.sql = sql
                calls.append((sql, params))
                if phase_probe and sql == 'SET TRANSACTION READ ONLY':
                    phase_probe('preflight')
                if phase_probe and 'INSERT INTO executions' in sql:
                    phase_probe('write')
                if 'DELETE ' in sql or (reject_writes and sql.lstrip().startswith(('INSERT', 'UPDATE'))):
                    raise AssertionError('unexpected database mutation')
            def fetchall(self):
                if 'FROM accounts' in self.sql: return [('acc1', 'org1')]
                if 'FROM raw_records' in self.sql: return [archived()] if cache is None else cache
                if 'FROM executions' in self.sql:
                    return [tuple(row[k] for k in ('external_id', 'sym', 'side', 'pside',
                                                  'price', 'qty', 'fee', 'when')) for row in previous]
                raise AssertionError(self.sql)
            def fetchone(self):
                if 'SELECT id FROM venues' in self.sql: return ('venue',)
                if 'SELECT id, organization_id FROM accounts' in self.sql: return writer_account
                if 'INSERT INTO import_jobs' in self.sql: return ('job',)
                if 'INSERT INTO instruments' in self.sql: return ('inst',)
                if 'INSERT INTO raw_records' in self.sql: return ('raw', False)
                if 'SELECT max(finished_at)' in self.sql: return (None,)
                raise AssertionError(self.sql)
        class Connection:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def cursor(self): return Cursor()
            def commit(self): commits.append(True)
        fake_db = types.SimpleNamespace(connect=lambda *a, **k: Connection())
        rebuild = unittest.mock.Mock(return_value={'trades': 1})
        fake_core = types.ModuleType('core.rebuild')
        fake_core.rebuild = rebuild
        stdout = io.StringIO()
        with patch.object(b, 'load_env'), \
             patch.dict(os.environ, {'BINGX_API_KEY': 'offline', 'DATABASE_URL': 'offline'}), \
             patch.dict(sys.modules, {'psycopg': fake_db, 'core.rebuild': fake_core}), \
             patch.object(sys, 'argv', ['bingx_api_sync.py', '--days', '89']), \
             patch.object(b, 'fetch_orders', side_effect=lambda days: (
                 phase_probe('fetch') if phase_probe else None, [order()])[1]), \
             patch.object(b, 'fetch_fill_details', return_value=[] if live is None else live), \
             patch.object(b, 'fetch_funding', return_value=[]), \
             patch.object(b, 'private', return_value=[]), contextlib.redirect_stdout(stdout):
            try:
                b.main()
            except BaseException:
                rebuild.assert_not_called()
                self.assertEqual(stdout.getvalue(), '')
                raise
        self.assertEqual(len(commits), 1)
        self.assertEqual(json.loads(stdout.getvalue())['trades'], 1)
        self.assertEqual(rebuild.call_args.kwargs, {'soft_delete': True})
        inserted = [params for sql, params in calls if 'INSERT INTO executions' in sql]
        self.assertEqual([x[3] for x in inserted], [x['external_id'] for x in previous])
        self.assertEqual(sum(x[7] for x in inserted), Decimal('3'))
        self.assertEqual([x[6] for x in inserted], [Decimal('14'), Decimal('15.5')])
        if writer_account == ('acc1', 'org1'):
            self.assertTrue(all(x[:2] == ('org1', 'acc1') for x in inserted))

    def test_full_main_imports_archive_using_persisted_ids_and_soft_rebuild(self):
        self._run_full_main()

    def test_main_blocks_changed_write_account(self):
        with self.assertRaisesRegex(ValueError, 'account.*changed'):
            self._run_full_main(('other', 'org1'))

    def test_invalid_persisted_numeric_or_naive_time_reject(self):
        current = dict(order(), commission='0')
        rows = [dict(row, commission='0') for row in details()]
        previous = b.detailed_fills([current], rows)
        variants = [dict(previous[0], fee=None),
                    dict(previous[0], when=previous[0]['when'].astimezone().replace(tzinfo=None)),
                    dict(previous[0], price=Decimal('NaN'))]
        for row in variants:
            with self.subTest(row=row):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.detailed_fills([current], rows, existing=[row])

    def test_missing_archive_commission_cannot_be_assumed_zero(self):
        current = dict(order(), commission='0')
        payload = dict(current, _fills=[dict(row, commission='0') for row in details()])
        del payload['commission']
        with self.assertRaisesRegex(ValueError, 'coverage'):
            b.restore_missing_fills([current], [], [archived(payload)])

    def test_main_rejects_missing_corrupt_cache_or_partial_live_before_writes(self):
        good = archived()
        for cache, live in [([], []), ([(good[0], good[1], 'bad')], []),
                            ([good], details()[:1])]:
            with self.subTest(cache=cache, live=live):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    self._run_full_main(cache=cache, live=live, reject_writes=True)

    def test_archive_identity_and_fill_totals_cannot_drift(self):
        for field, value in [('orderId', '2'), ('symbol', 'ETH-USDT'), ('side', 'SELL'),
                             ('positionID', 'p2'), ('positionSide', 'SHORT'),
                             ('executedQty', '4'), ('commission', '-0.04')]:
            payload = dict(order(), _fills=details())
            payload[field] = value
            with self.subTest(field=field):
                with self.assertRaisesRegex(ValueError, 'coverage'):
                    b.restore_missing_fills([order()], [], [archived(payload)])

    def test_absent_account_cannot_borrow_archive(self):
        class Cursor:
            def execute(self, sql, params): pass
            def fetchall(self): return []
        with self.assertRaisesRegex(ValueError, 'coverage'):
            b.prepare_fills(Cursor(), [order()], [])


if __name__ == '__main__':
    unittest.main()
