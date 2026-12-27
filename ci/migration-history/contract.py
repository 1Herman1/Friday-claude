#!/usr/bin/env python3
"""Offline source and assertion checks. Does not launch Prisma or PostgreSQL."""
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from history import validate, compare

ROOT = Path(__file__).resolve().parent


def verify_payload(root=ROOT):
    pins = json.loads((root/'payload-pins.json').read_text())
    for rel, digest in pins.items():
        path = root/rel
        if path.is_symlink() or not path.is_file():
            raise ValueError('missing or nonregular input: '+rel)
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError('input changed: '+rel)
    expected = json.loads((root/'expected.json').read_text())
    full = root/'projects/perfect-skin/server/prisma'
    base = root/'baseline24'
    for folder, count in [(full, 25), (base, 24)]:
        sqls = sorted((folder/'migrations').glob('*/migration.sql'))
        actual = [{'name':p.parent.name, 'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in sqls]
        if actual != expected[:count]:
            raise ValueError('migration set changed')
    if (full/'migrations/migration_lock.toml').read_bytes() != (base/'migrations/migration_lock.toml').read_bytes():
        raise ValueError('migration lock differs')
    for schema in [full/'schema.prisma', base/'schema.prisma']:
        text = schema.read_text()
        if 'env("PS_DATABASE_URL")' not in text or 'env("DATABASE_URL")' in text:
            raise ValueError('wrong datasource')
    lock = json.loads((root/'package-lock.json').read_text())
    pkg = json.loads((root/'package.json').read_text())
    if lock['packages']['']['dependencies'] != pkg['dependencies']:
        raise ValueError('lock root differs')
    for name in ['prisma', '@prisma/client']:
        if pkg['dependencies'][name] != '5.22.0' or lock['packages']['node_modules/'+name]['version'] != '5.22.0':
            raise ValueError('wrong Prisma version')
    for name, entry in lock['packages'].items():
        if not name:
            continue
        if not entry['resolved'].startswith('https://registry.npmjs.org/') or not entry['integrity'].startswith('sha512-'):
            raise ValueError('untrusted package source')
        for dep in {**entry.get('dependencies', {}), **entry.get('optionalDependencies', {})}:
            if 'node_modules/'+dep not in lock['packages']:
                raise ValueError('dependency missing')


class Contract(unittest.TestCase):
    def setUp(self):
        self.expected = json.loads((ROOT/'expected.json').read_text())
        self.rows = [dict(id=str(i), migration_name=m['name'], checksum=m['sha256'],
                          started_at='2026-01-01T00:00:00+00:00', finished_at='2026-01-01T00:00:01+00:00',
                          rolled_back_at=None, applied_steps_count=1, logs=None)
                     for i, m in enumerate(self.expected)]

    def test_exact_payload_and_lock(self):
        verify_payload()

    def test_complete_history(self):
        validate(self.rows, self.expected)
        validate(self.rows[:24], self.expected[:24])

    def test_missing_extra_duplicate_and_wrong_order(self):
        for rows in [[], self.rows[:-1], self.rows+[self.rows[-1]], self.rows[::-1], self.rows[:24]+[self.rows[0]]]:
            with self.subTest(count=len(rows)), self.assertRaises(ValueError):
                validate(rows, self.expected)

    def test_incomplete_failed_or_corrupt_history(self):
        for key, value in [('id',''), ('id','1'), ('checksum','bad'), ('started_at',None),
                           ('finished_at',None), ('finished_at','2025-01-01'),
                           ('rolled_back_at','2026-01-01'), ('applied_steps_count',0),
                           ('applied_steps_count',2), ('logs','failure')]:
            rows = copy.deepcopy(self.rows)
            rows[0][key] = value
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate(rows, self.expected)

    def test_redeploy_and_upgrade_preserve_every_history_field(self):
        compare(self.rows, copy.deepcopy(self.rows))
        compare(self.rows, copy.deepcopy(self.rows[:24]), prefix=True)
        for field in self.rows[0]:
            rows = copy.deepcopy(self.rows)
            rows[0][field] = 'changed'
            with self.subTest(field=field), self.assertRaises(ValueError):
                compare(rows, self.rows)
            with self.subTest(field=field, prefix=True), self.assertRaises(ValueError):
                compare(rows, self.rows[:24], prefix=True)

    def test_legacy_value_mutation_rejected(self):
        before = {'users':[{'id':'legacy-guest','email':None}], 'orders':[{'total':10000}], 'bonus_accounts':[{'userId':None}]}
        compare(before, copy.deepcopy(before))
        for table in before:
            after = copy.deepcopy(before)
            after[table][0]['newValue'] = 'overwrite'
            with self.subTest(table=table), self.assertRaises(ValueError):
                compare(after, before)

    def test_sql_readback_and_fixed_destination(self):
        history = (ROOT/'history.sql').read_text()
        self.assertIn('SELECT * FROM public._prisma_migrations', history)
        self.assertIn('ORDER BY migration_name', history)
        run = (ROOT/'run.sh').read_text()
        self.assertIn('127.0.0.1:${PS_CI_PORT}', run)
        self.assertIn('migrate deploy --schema', run)
        self.assertIn('migrate status --schema', run)
        self.assertIn('python3 history.py prefix', run)
        self.assertIn('test -f node_modules/.prisma/ps-client/index.js', run)
        for forbidden in ['killpg', 'SIGKILL', 'kill -0', 'pg_ctl', 'initdb', 'migrate resolve', 'db push', 'migrate reset', 'npx ']:
            self.assertNotIn(forbidden, run)
        legacy = (ROOT/'legacy-snapshot.sql').read_text()
        for table in ['users u', 'orders o', 'bonus_accounts b']:
            self.assertIn(table, legacy)

    def test_fake_psql_actual_sql_helper_argv(self):
        """Fake boundary only: execute actual helper; no DB/history claim."""
        run = (ROOT/'run.sh').read_text()
        helper = re.search(r'^sql\(\) \{[^\n]+\n', run, re.M).group()
        service = re.search(r'^service=.*$', run, re.M).group()
        initial = re.search(r'^export PS_DATABASE_URL=.*$', run, re.M).group()
        per_mode = re.search(r'^  export PS_DATABASE_URL=.*$', run, re.M).group()
        with tempfile.TemporaryDirectory(prefix='ps-fake-psql-') as tmp:
            fake = Path(tmp)/'psql'
            fake.write_text('#!/bin/bash\nprintf "%s\\0" "$@"\n')
            fake.chmod(0o700)
            env = dict(os.environ, PATH=tmp+os.pathsep+os.environ['PATH'],
                       PGHOST='untrusted.invalid', PGPORT='1', PGDATABASE='wrong',
                       PGUSER='wrong', PGOPTIONS='bad', PS_DATABASE_URL='untrusted')
            for port in ['5432', '49173']:
                for database in ['postgres', 'ps_fresh', 'ps_upgrade']:
                    with self.subTest(port=port, database=database):
                        env['PS_CI_PORT'] = port
                        mode = database.removeprefix('ps_')
                        assignment = initial if database == 'postgres' else per_mode
                        script = (service+'\nmode='+mode+'\n'+assignment+'\n'+helper+
                                  'printf "%s\\n" "$PS_DATABASE_URL" >&2\nsql "$@"\n')
                        args = ['-c', 'SELECT current_database(), current_user();']
                        result = subprocess.run(['bash', '-c', script, 'fake-boundary', *args],
                                                env=env, capture_output=True)
                        uri = f'postgresql://ps_ci:ps_ci_ephemeral@127.0.0.1:{port}/{database}'
                        self.assertEqual(result.returncode, 0, result.stderr)
                        self.assertEqual(result.stdout.decode().split('\0')[:-1],
                                         ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1',
                                          '--dbname='+uri, *args])
                        self.assertEqual(result.stderr.decode(), uri+'?schema=public\n')

    def test_fake_psql_actual_sql_and_record_error_propagation(self):
        """Fake psql errors must survive both sql() and record() unchanged."""
        run = (ROOT/'run.sh').read_text()
        helper = re.search(r'^sql\(\) \{[^\n]+\n', run, re.M).group()
        record = re.search(r'^record\(\) \{\n.*?^\}\n', run, re.M | re.S).group()
        with tempfile.TemporaryDirectory(prefix='ps-fake-errors-') as tmp:
            fake = Path(tmp)/'psql'
            fake.write_text('#!/bin/bash\nprintf "fake psql stdout\\n"\n'
                            'printf "fake psql original error\\n" >&2\nexit "${!#}"\n')
            fake.chmod(0o700)
            (Path(tmp)/'results').mkdir()
            env = dict(os.environ, PATH=tmp+os.pathsep+os.environ['PATH'])
            for code in [2, 42]:
                for call in ['sql', 'record fake-error sql']:
                    with self.subTest(code=code, call=call):
                        script = ('set -euo pipefail\nPS_DATABASE_URL='
                                  'postgresql://ps_ci:ps_ci_ephemeral@127.0.0.1:49173/postgres?schema=public\n'+
                                  helper+record+call+' -c "$1"\necho unreachable\n')
                        result = subprocess.run(['bash', '-c', script, 'fake-boundary', str(code)],
                                                cwd=tmp, env=env, capture_output=True)
                        self.assertEqual(result.returncode, code)
                        self.assertEqual(result.stdout, b'fake psql stdout\n')
                        self.assertEqual(result.stderr, b'fake psql original error\n')
                        if call.startswith('record'):
                            self.assertEqual((Path(tmp)/'results/fake-error.exit').read_text(), str(code)+'\n')
                            self.assertEqual((Path(tmp)/'results/fake-error.stdout').read_bytes(), result.stdout)
                            self.assertEqual((Path(tmp)/'results/fake-error.stderr').read_bytes(), result.stderr)


if __name__ == '__main__':
    unittest.main(verbosity=2)
