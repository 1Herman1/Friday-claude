"""Offline adapter checks. These do not start or emulate Herdr."""
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
REV = 'a' * 64


class AdapterTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        self.db = self.root / 'ledger.sqlite'

    def tearDown(self):
        self.tmp.cleanup()

    def delivery(self, revision=REV, job='fixture-j1', outcome='done'):
        env = {'PATH': '/usr/bin:/bin', 'HOME': str(self.root),
               'TMPDIR': str(self.root), 'TMP': str(self.root), 'TEMP': str(self.root)}
        return subprocess.run([sys.executable, '-I', '-B', str(HERE / 'adapter.py'),
                               str(self.db), job, revision, outcome],
                              env=env, cwd=self.root, capture_output=True, text=True, timeout=10)

    def test_two_independent_deliveries_one_durable_event(self):
        first, second = self.delivery(), self.delivery()
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertEqual(second.returncode, 0, second.stderr)
        self.assertEqual(json.loads(first.stdout)['state'], 'done')
        self.assertEqual(json.loads(second.stdout)['attempts'], 1)
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute('select count(*) from effects').fetchone()[0], 1)
            self.assertEqual(db.execute('select deliveries from jobs').fetchone()[0], 2)

    def test_wrong_revision_rejected_without_mutation(self):
        self.assertEqual(self.delivery().returncode, 0)
        before = self.db.read_bytes()
        bad = self.delivery(revision='b' * 64)
        self.assertNotEqual(bad.returncode, 0)
        self.assertEqual(self.db.read_bytes(), before)

    def test_invalid_identifiers_reject_before_creating_ledger(self):
        canary = self.root / 'canary'
        canary.write_text('nonsecret-unchanged')
        for job, revision in [('../canary', REV), ('x/../../canary', REV),
                              ('fixture-j1', 'not-a-sha256'), ('fixture-j1;touch canary', REV)]:
            with self.subTest(job=job, revision=revision):
                self.assertNotEqual(self.delivery(job=job, revision=revision).returncode, 0)
                self.assertFalse(self.db.exists())
                self.assertEqual(canary.read_text(), 'nonsecret-unchanged')

    def test_terminal_negative_states_never_replay(self):
        for state in ['error', 'blocked', 'cancelled', 'unknown']:
            with self.subTest(state=state):
                first = self.delivery(job='j-' + state, outcome=state)
                self.assertEqual(first.returncode, 0, first.stderr)
                self.assertEqual(json.loads(first.stdout)['state'], state)
                second = self.delivery(job='j-' + state)
                self.assertEqual(second.returncode, 0, second.stderr)
                receipt = json.loads(second.stdout)
                self.assertEqual(receipt['state'], state)
                self.assertEqual(receipt['attempts'], 1)
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute('select count(*) from effects').fetchone()[0], 0)

    def test_private_ledger_permissions(self):
        self.assertEqual(self.delivery().returncode, 0)
        self.assertEqual(self.db.stat().st_mode & 0o777, 0o600)


if __name__ == '__main__':
    unittest.main(verbosity=2)
