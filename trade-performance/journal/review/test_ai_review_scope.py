"""Organization boundary of actual context SQL, offline SQLite translation only.

No PostgreSQL/model/env loader. Only placeholders and PostgreSQL ANY(array)
are translated; WHERE/JOIN/numbering/aggregates execute unchanged in SQLite.
"""
import importlib.machinery
import importlib.util
import json
from datetime import date, datetime, timedelta
from pathlib import Path
import sqlite3
import sys
import types
import unittest
from unittest.mock import patch

if 'psycopg' not in sys.modules and importlib.util.find_spec('psycopg') is None:
    pg = types.ModuleType('psycopg')
    pg.__spec__ = importlib.machinery.ModuleSpec('psycopg', loader=None)
    def forbidden_connect(*args, **kwargs):
        raise AssertionError('No real PostgreSQL in context tests')
    pg.connect = forbidden_connect
    sys.modules['psycopg'] = pg
import ai_review as ar


class SQLiteCursor:
    def __init__(self, conn):
        self.cur = conn.cursor()

    def execute(self, sql, args=()):
        args = list(args)
        if 'ANY(%s)' in sql:
            index = sql[:sql.index('ANY(%s)')].count('%s')
            values = list(args[index])
            sql = sql.replace('= ANY(%s)', 'IN (' + ','.join('%s' for _ in values) + ')')
            args[index:index + 1] = values
        def value(x):
            return x.isoformat() if isinstance(x, (date, datetime)) else x
        self.cur.execute(sql.replace('%s', '?'), tuple(value(x) for x in args))

    def convert(self, row):
        if row is None:
            return None
        return tuple(datetime.fromisoformat(x) if x is not None and col[0] in
                     ('opened_at', 'closed_at', 'created_at', 'executed_at') else x
                     for col, x in zip(self.cur.description, row))

    def fetchone(self):
        return self.convert(self.cur.fetchone())

    def fetchall(self):
        return [self.convert(row) for row in self.cur.fetchall()]


class ContextScopeTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.cur = SQLiteCursor(self.db)
        self.addCleanup(self.cur.cur.close)
        schema = json.loads((Path(__file__).parent / '.fixtures/schema-columns.json').read_text())['tables']
        for table in ('organizations', 'instruments', 'trades', 'notes', 'executions',
                      'rules', 'trade_rule_violations'):
            columns = []
            for name, kind in schema[table].items():
                dtype = 'NUMERIC' if kind.rstrip('?') in ('Decimal', 'Int', 'Boolean', 'BigInt') else 'TEXT'
                columns.append(name + ' ' + dtype)
            self.db.execute('CREATE TABLE ' + table + '(' + ','.join(columns) + ')')
        self.db.execute('CREATE TABLE playbooks(id TEXT, name TEXT)')
        self.insert('organizations', id='own', slug='german')
        self.insert('organizations', id='foreign', slug='other')
        self.insert('instruments', id='bingx', base_asset='BTC', venue_id='bingx')
        self.insert('instruments', id='mexc', base_asset='BTC', venue_id='mexc')
        self.when = datetime(2026, 11, 5, 12, tzinfo=ar.MSK)
        self.trade('target', self.when, reason='OWN_TARGET')
        self.note('own-day', text='OWN_DAY_NOTE')
        self.note('own-trade', trade_id='target', text='OWN_TRADE_NOTE')
        self.note('own-audio', trade_id='target', text='RAW_AUDIO_TEXT', transcript='OWN_TRANSCRIPT')
        self.note('deleted', text='DELETED_NOTE', deleted_at=self.when.isoformat())
        # Fail loudly if a future builder starts inference or reads configuration.
        self.env = patch.object(ar, 'env', side_effect=AssertionError('env loader forbidden'))
        self.model = patch.object(ar, 'call_codex', side_effect=AssertionError('model forbidden'))
        self.env.start()
        self.model.start()
        self.addCleanup(self.env.stop)
        self.addCleanup(self.model.stop)

    def insert(self, table, **row):
        self.db.execute('INSERT INTO ' + table + '(' + ','.join(row) + ') VALUES (' +
                        ','.join('?' for _ in row) + ')', tuple(row.values()))

    def trade(self, tid, opened, org='own', reason='OWN_OTHER', instrument='bingx', net=2, deleted=None):
        self.insert('trades', id=tid, organization_id=org, instrument_id=instrument,
                    executor='HUMAN', side='LONG', status='CLOSED', opened_at=opened.isoformat(),
                    closed_at=(opened + timedelta(minutes=10)).isoformat(), entry_avg=10,
                    exit_avg=11, max_qty=1, net_pnl=net, entry_reason=reason, deleted_at=deleted)

    def note(self, nid, **extra):
        row = dict(id=nid, organization_id='own', trade_id=None, day_date=self.when.date().isoformat(),
                   created_at=self.when.isoformat(), kind='TEXT', text=None)
        row.update(extra)
        self.insert('notes', **row)

    def assert_own_notes(self, ctx):
        for marker in ('OWN_DAY_NOTE', 'OWN_TRADE_NOTE', 'OWN_TRANSCRIPT'):
            self.assertIn(marker, ctx)
        for marker in ('RAW_AUDIO_TEXT', 'DELETED_NOTE'):
            self.assertNotIn(marker, ctx)

    def test_trade_day_notes_are_org_scoped_before_context(self):
        self.note('foreign-day', organization_id='foreign', text='FOREIGN_ORG_NOTE')
        self.note('foreign-linked', organization_id='foreign', trade_id='target', text='FOREIGN_ORG_NOTE_LINKED')
        ctx = ar.build_trade(self.cur, 'target')['ctx']
        self.assert_own_notes(ctx)
        self.assertNotIn('FOREIGN_ORG_NOTE', ctx)
        # Actual helper, not a mock of its result; OR precedence must not bypass ORG.
        notes = ar.notes_for(self.cur, 'n.trade_id = %s OR n.day_date = %s',
                             ('target', self.when.date()))
        self.assertNotIn('FOREIGN_ORG_NOTE', '\n'.join(notes))

    def test_trade_comparables_preserve_global_numbers_and_other_venue(self):
        self.trade('foreign-old', self.when - timedelta(days=2), org='foreign', reason='FOREIGN_OLD')
        self.trade('own-mexc', self.when - timedelta(hours=2), instrument='mexc', reason='OWN_MEXC')
        self.trade('foreign-recent', self.when - timedelta(hours=1), org='foreign', reason='FOREIGN_RECENT')
        self.trade('deleted-trade', self.when - timedelta(hours=3), reason='DELETED_TRADE', deleted=self.when.isoformat())
        job = ar.build_trade(self.cur, 'target')
        self.assertEqual(job['title'], '#4 BTC LONG')
        self.assert_own_notes(job['ctx'])
        before, similar = job['ctx'].split('## Сделки за 24ч до входа\n')[1].split('## Похожие сделки в прошлом')
        for block in (before, similar):
            self.assertIn('#2 BTC LONG', block)
            self.assertIn('OWN_MEXC', block)
            self.assertNotIn('FOREIGN_', block)
            self.assertNotIn('DELETED_TRADE', block)
        self.assertEqual(ar.build_trade(self.cur, '#4')['trade_id'], 'target')

    def test_foreign_explicit_targets_rejected_without_falling_back(self):
        self.trade('foreign', self.when + timedelta(hours=1), org='foreign', reason='FOREIGN_TARGET')
        for spec in ('foreign', '#2'):
            with self.subTest(spec=spec), self.assertRaises(SystemExit):
                ar.build_trade(self.cur, spec)

    def test_last_selects_own_closed_trade_not_foreign_or_deleted(self):
        self.trade('foreign', self.when + timedelta(hours=1), org='foreign')
        self.trade('deleted', self.when + timedelta(hours=2), deleted=self.when.isoformat())
        self.assertEqual(ar.build_trade(self.cur, 'last')['trade_id'], 'target')
        self.db.execute("UPDATE trades SET status='OPEN' WHERE id='target'")
        self.assertEqual(ar.build_trade(self.cur, 'target')['trade_id'], 'target')
        with self.assertRaises(SystemExit):
            ar.build_trade(self.cur, 'last')
        with self.assertRaises(SystemExit):
            ar.build_trade(self.cur, 'deleted')

    def test_week_context_excludes_foreign_trades_and_both_note_date_branches(self):
        self.trade('own-mexc', self.when + timedelta(hours=1), instrument='mexc', reason='OWN_MEXC', net=4)
        self.trade('foreign-week', self.when + timedelta(hours=2), org='foreign', reason='FOREIGN_WEEK', net=999)
        self.trade('deleted-week', self.when + timedelta(hours=3), reason='DELETED_TRADE', deleted=self.when.isoformat())
        self.note('foreign-date', organization_id='foreign', created_at=(self.when - timedelta(days=30)).isoformat(), text='FOREIGN_ORG_NOTE_DAY')
        self.note('foreign-created', organization_id='foreign', day_date=None, text='FOREIGN_ORG_NOTE_CREATED')
        self.note('own-created', day_date=None, text='OWN_CREATED_NOTE')
        job = ar.build_week(self.cur, self.when.date(), self.when.date())
        self.assert_own_notes(job['ctx'])
        self.assertIn('OWN_CREATED_NOTE', job['ctx'])
        self.assertIn('OWN_MEXC', job['ctx'])
        self.assertNotIn('FOREIGN_', job['ctx'])
        self.assertNotIn('DELETED_TRADE', job['ctx'])
        self.assertEqual(job['n'], 2)
        self.assertIn('Сделок 2, net 6.00', job['ctx'])

    def test_week_historical_comparison_is_org_scoped_without_renumbering(self):
        self.trade('own-win', self.when - timedelta(days=3), net=3)
        self.trade('own-loss', self.when - timedelta(days=2), net=-1, instrument='mexc')
        self.trade('foreign-history', self.when - timedelta(days=4), org='foreign', net=999)
        job = ar.build_week(self.cur, self.when.date(), self.when.date())
        self.assertIn('#4 BTC LONG', job['ctx'])
        self.assertIn('Для сравнения вся история до периода: сделок 2, net 2.00, WR 50%, PF 3.00', job['ctx'])
        self.db.execute("DELETE FROM trades WHERE organization_id='own'")
        empty = ar.build_week(self.cur, self.when.date(), self.when.date())
        self.assertEqual(empty['n'], 0)
        self.assertIn('Сделок 0, net 0.00', empty['ctx'])
        self.assertIn('Для сравнения вся история до периода: сделок 0, net 0.00', empty['ctx'])


if __name__ == '__main__':
    unittest.main()
