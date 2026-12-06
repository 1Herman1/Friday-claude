"""Synthetic component contracts only; never probes or launches a guest."""
import copy
import hashlib
import importlib.util
import os
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent


def load():
    path = HERE / 'guest_contract.py'
    if not path.is_file():
        return None
    spec = importlib.util.spec_from_file_location('guest_contract', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def report():
    env = {
        'HOME': '/home/pilot/hp/h', 'TMPDIR': '/home/pilot/hp/t',
        'TMP': '/home/pilot/hp/t', 'TEMP': '/home/pilot/hp/t',
        'XDG_RUNTIME_DIR': '/home/pilot/hp/r',
        'XDG_STATE_HOME': '/home/pilot/hp/s',
        'XDG_CONFIG_HOME': '/home/pilot/hp/c',
        'HC_SOCKET': '/home/pilot/hp/r/c.sock', 'HC_SESSION': 'fixture-0123',
        'PATH': '/usr/bin:/bin', 'SHELL': '/bin/sh',
    }
    return {
        'kind': 'synthetic-offline-report-v1',
        'release': '0.1.23',
        'source_commit': 'd21484342a1431b018f41e753b328ad049983649',
        'host_id': 'fixture-linux-only', 'os': 'Linux', 'arch': 'x86_64',
        'uid': 1000, 'isolation': 'disposable-os',
        'host_sharing': [], 'secrets': [], 'agent_sockets': [],
        'public_endpoints': [], 'prefix': '/home/pilot/hp',
        'boundary': 'whole-disposable-guest',
        'restart_scope': 'owned-core-and-holders-only',
        'envs': {stage: dict(env) for stage in ('client', 'core', 'holder', 'restart')},
    }


class AdmissionTests(unittest.TestCase):
    def test_synthetic_admission_is_strict_and_never_arms_native(self):
        m = load()
        self.assertIsNotNone(m, 'missing offline guest contract')
        good = report()
        result = m.admit(good)
        self.assertEqual(result['offline_eligible'], True)
        self.assertIs(result['native_authorized'], False)
        self.assertEqual(result['native_R9'], 'BLOCKED')
        self.assertEqual(good, report(), 'admission must not mutate evidence')
        cases = []
        for key, value in [
            ('kind', 'live'), ('host_id', ''), ('os', 'Darwin'), ('os', 'linux'),
            ('uid', 0), ('uid', True), ('arch', 'unknown'),
            ('isolation', 'same-account-prefix'), ('host_sharing', ['host-home']),
            ('secrets', ['fixture-secret-marker']), ('agent_sockets', ['fixture-socket']),
            ('public_endpoints', ['fixture-endpoint']),
            ('boundary', 'prefix-only'), ('restart_scope', 'all-user-processes'),
            ('source_commit', 'f' * 40), ('release', '0.1.22'),
            ('prefix', '/run/user/1000'), ('prefix', '/tmp/hp'),
            ('prefix', '/home/pilot/hp/../hp'), ('prefix', '/home/pilot/hp/'),
        ]:
            bad = report(); bad[key] = value; cases.append((key + ':' + str(value), bad))
        for key in report():
            bad = report(); del bad[key]; cases.append(('missing-' + key, bad))
        bad = report(); bad['native_authorized'] = True; cases.append(('forged-approval', bad))
        for stage in ('client', 'core', 'holder', 'restart'):
            for key, value in [('XDG_RUNTIME_DIR', '/run/user/1000'), ('TMPDIR', '/tmp'),
                               ('HC_SOCKET', '/tmp/core.sock'), ('HOME', '/home/pilot'),
                               ('HC_SESSION', 'different')]:
                bad = report(); bad['envs'][stage][key] = value
                cases.append((stage + '-' + key, bad))
            for key in ('GIT_DIR', 'GIT_CONFIG_COUNT', 'PYTHONPATH', 'NODE_PATH', 'NODEPATH',
                        'SSH_AUTH_SOCK', 'SSH_CONNECTION', 'HC_LAUNCHD_DIRECT', 'API_KEY'):
                bad = report(); bad['envs'][stage][key] = 'fixture-marker'
                cases.append((stage + '-extra-' + key, bad))
        for name, bad in cases:
            with self.subTest(case=name):
                with self.assertRaises(ValueError):
                    m.admit(bad)


class RecoveryTests(unittest.TestCase):
    def test_no_resume_and_registered_resume_are_distinct(self):
        m = load()
        self.assertTrue(hasattr(m, 'recovery'), 'missing split recovery contract')
        rec = {'kind': 'synthetic-ledger-reentry-v1', 'job_id': 'job-0123',
               'input_sha256': hashlib.sha256(b'bounded input').hexdigest()}
        self.assertEqual(m.recovery('holder-lost', None), 'fresh-shell-no-job-delivery')
        self.assertEqual(m.recovery('holder-lost', rec), 'ledger-reentry-not-external-replay')
        for record in (None, rec):
            self.assertEqual(m.recovery('core-restart-live-holder', record), 'observe-existing-program')
        for event, record in [('reboot', rec), ('unknown', None), ('holder-lost', {}),
                              ('holder-lost', dict(rec, argv=['untrusted-command'])),
                              ('holder-lost', dict(rec, job_id='../bad')),
                              ('holder-lost', dict(rec, input_sha256='0' * 63))]:
            with self.subTest(event=event, record=record):
                with self.assertRaises(ValueError):
                    m.recovery(event, record)


class LedgerHandoffTests(unittest.TestCase):
    def test_resume_reentry_binds_actual_bytes_and_deduplicates(self):
        import tempfile
        import sqlite3
        m = load()
        self.assertTrue(hasattr(m, 'deliver_fixture'), 'missing immutable-byte ledger handoff')
        root = Path(tempfile.mkdtemp(prefix='resume-ledger-')).resolve()
        payload = b'bounded input'
        digest = hashlib.sha256(payload).hexdigest()
        rec = {'kind': 'synthetic-ledger-reentry-v1', 'job_id': 'job-0123', 'input_sha256': digest}
        invoke = lambda **kw: m.deliver_fixture(root, report(), 'job-0123', payload, digest, **kw)
        first = invoke()
        self.assertEqual((first['attempts'], first['deliveries']), (1, 1))
        db = root / 'ledger.db'
        before = db.read_bytes()
        self.assertEqual(invoke(event='holder-lost')['action'], 'fresh-shell-no-job-delivery')
        self.assertEqual(invoke(event='core-restart-live-holder', resume_record=rec)['action'], 'observe-existing-program')
        self.assertEqual(db.read_bytes(), before, 'non-reentry must not deliver')
        for n in range(2, 5):
            row = invoke(event='holder-lost', resume_record=rec)
            self.assertEqual((row['attempts'], row['deliveries']), (1, n))
        with sqlite3.connect(str(db)) as conn:
            self.assertEqual(conn.execute('SELECT count(*) FROM effects').fetchone()[0], 1)
            self.assertEqual(conn.execute('SELECT revision FROM effects').fetchone()[0], digest)
        before = db.read_bytes()
        other = b'changed input'; other_digest = hashlib.sha256(other).hexdigest()
        bad_cases = [
            (payload, '0' * 64, rec),
            (other, digest, rec),
            (payload, digest, dict(rec, job_id='other-job')),
            (other, other_digest, dict(rec, input_sha256=other_digest)),
        ]
        for data, pin, resume in bad_cases:
            with self.subTest(data=data, pin=pin):
                with self.assertRaises(ValueError):
                    m.deliver_fixture(root, report(), 'job-0123', data, pin,
                                      event='holder-lost', resume_record=resume)
                self.assertEqual(db.read_bytes(), before, 'rejected input changed ledger')
        empty = Path(tempfile.mkdtemp(prefix='no-resume-')).resolve()
        m.deliver_fixture(empty, report(), 'job-0123', payload, digest, event='holder-lost')
        self.assertEqual(list(empty.iterdir()), [], 'fresh shell must not create ledger')
        negative = Path(tempfile.mkdtemp(prefix='negative-resume-')).resolve()
        m.deliver_fixture(negative, report(), 'job-0123', payload, digest, outcome='unknown')
        row = m.deliver_fixture(negative, report(), 'job-0123', payload, digest,
                                event='holder-lost', resume_record=rec)
        self.assertEqual((row['state'], row['attempts'], row['deliveries']), ('unknown', 1, 2))
        with sqlite3.connect(str(negative / 'ledger.db')) as conn:
            self.assertEqual(conn.execute('SELECT count(*) FROM effects').fetchone()[0], 0)
        unsafe = report(); unsafe['os'] = 'Darwin'
        untouched = Path(tempfile.mkdtemp(prefix='admission-negative-')).resolve()
        with self.assertRaises(ValueError):
            m.deliver_fixture(untouched, unsafe, 'job-0123', payload, digest)
        self.assertEqual(list(untouched.iterdir()), [])
        target = untouched / 'canary'; target.write_bytes(b'preserve')
        (untouched / 'ledger.db').symlink_to(target)
        with self.assertRaises(ValueError):
            m.deliver_fixture(untouched, report(), 'job-0123', payload, digest)
        self.assertEqual(target.read_bytes(), b'preserve')


class WriteBoundaryTests(unittest.TestCase):
    def test_write_boundary_rejects_bad_roots_links_and_dependency_before_db_creation(self):
        import tempfile
        import shutil
        m = load()
        payload = b'bounded input'; digest = hashlib.sha256(payload).hexdigest()
        temp = Path(os.environ['TMPDIR']).resolve()
        fresh = lambda: Path(tempfile.mkdtemp(prefix='write-guard-')).resolve()
        parent = fresh(); nested = parent / 'nested'; nested.mkdir(mode=0o700)
        public = fresh(); public.chmod(0o755)
        alias_parent = fresh(); alias = alias_parent / 'alias'; alias.symlink_to(parent, target_is_directory=True)
        for path in (nested, public, alias, Path('.')):
            with self.subTest(path=path):
                with self.assertRaises(ValueError):
                    m.deliver_fixture(path, report(), 'job-0123', payload, digest)
                self.assertFalse((parent / 'ledger.db').exists())
                self.assertFalse((public / 'ledger.db').exists())
        linked = fresh(); canary = linked / 'canary'; canary.write_bytes(b'preserve'); canary.chmod(0o600)
        os.link(str(canary), str(linked / 'ledger.db'))
        with self.assertRaises(ValueError):
            m.deliver_fixture(linked, report(), 'job-0123', payload, digest)
        self.assertEqual(canary.read_bytes(), b'preserve')
        copied = fresh()
        shutil.copyfile(str(HERE / 'guest_contract.py'), str(copied / 'guest_contract.py'))
        (copied / 'ledger_0122.py').write_text('raise RuntimeError("must not import")\n')
        spec = importlib.util.spec_from_file_location('tampered_fixture', copied / 'guest_contract.py')
        tampered = importlib.util.module_from_spec(spec); spec.loader.exec_module(tampered)
        target = fresh()
        with self.assertRaisesRegex(ValueError, 'dependency mismatch'):
            tampered.deliver_fixture(target, report(), 'job-0123', payload, digest)
        self.assertEqual(list(target.iterdir()), [])
        for kwargs in ({'outcome': 'retry'}, {'event': 'initial', 'resume_record': {}},
                       {'event': 'holder-lost', 'resume_record': {'argv': ['not-a-command']}}):
            with self.subTest(kwargs=kwargs):
                with self.assertRaises(ValueError):
                    m.deliver_fixture(target, report(), 'job-0123', payload, digest, **kwargs)
                self.assertEqual(list(target.iterdir()), [])
        old_mode = temp.stat().st_mode & 0o777
        temp.chmod(0o755)
        try:
            with self.assertRaisesRegex(ValueError, 'private TMPDIR'):
                m.deliver_fixture(target, report(), 'job-0123', payload, digest)
        finally:
            temp.chmod(old_mode)
        self.assertEqual(list(target.iterdir()), [])


class OverlapRegressionTests(unittest.TestCase):
    def test_source_and_dependency_roots_are_disjoint_from_output(self):
        import shutil
        import stat
        import tempfile
        temp = Path(os.environ['TMPDIR']).resolve()
        payload = b'TESTONLY overlap regression'
        digest = hashlib.sha256(payload).hexdigest()

        def fingerprint(base):
            result = {}
            for p in sorted(base.rglob('*')):
                info = p.lstat()
                result[str(p.relative_to(base))] = (
                    stat.S_IMODE(info.st_mode), info.st_nlink,
                    ('symlink', os.readlink(str(p))) if p.is_symlink() else
                    ('dir', None) if p.is_dir() else ('file', hashlib.sha256(p.read_bytes()).hexdigest()))
            return result

        for protected in ('source', 'dependency'):
            for relation in ('equal', 'output-ancestor', 'output-descendant'):
                for alias in (False, True):
                    with self.subTest(protected=protected, relation=relation, output_alias=alias):
                        base = Path(tempfile.mkdtemp(prefix='overlap-', dir=str(temp))).resolve()
                        src = base / 'source'; src.mkdir(mode=0o700)
                        for name in ('guest_contract.py', 'ledger_0122.py'):
                            shutil.copyfile(str(HERE / name), str(src / name))
                        if protected == 'source':
                            protected_root = src
                        else:
                            protected_root = base / 'dependency'; protected_root.mkdir(mode=0o700)
                            shutil.copyfile(str(src / 'ledger_0122.py'), str(protected_root / 'ledger_0122.py'))
                            (src / 'ledger_0122.py').unlink()
                            (src / 'ledger_0122.py').symlink_to(protected_root / 'ledger_0122.py')
                        if relation == 'equal':
                            out = protected_root
                        elif relation == 'output-ancestor':
                            out = base
                        else:
                            out = protected_root / 'output'; out.mkdir(mode=0o700)
                        # Load through a source alias too: __file__ must be canonicalized.
                        source_alias = base / 'source-alias'; source_alias.symlink_to(src, target_is_directory=True)
                        spec = importlib.util.spec_from_file_location('TESTONLY_overlap', source_alias / 'guest_contract.py')
                        m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
                        target = out
                        if alias:
                            target = base / 'output-alias'; target.symlink_to(out, target_is_directory=True)
                        before = fingerprint(base)
                        old = os.environ['TMPDIR']; os.environ['TMPDIR'] = str(out.parent)
                        try:
                            with self.assertRaisesRegex(ValueError, 'canonical|overlap'):
                                m.deliver_fixture(target, report(), 'overlap-test', payload, digest)
                        finally:
                            os.environ['TMPDIR'] = old
                        self.assertEqual(fingerprint(base), before, 'rejection mutated disposable source/dependency tree')


class BytecodeRegressionTests(unittest.TestCase):
    def test_verified_source_bytes_execute_despite_preexisting_normal_and_optimized_caches(self):
        import json
        import marshal
        import shutil
        import sqlite3
        import struct
        import tempfile
        temp = Path(os.environ['TMPDIR']).resolve()
        src = Path(tempfile.mkdtemp(prefix='bytecode-source-', dir=str(temp))).resolve()
        out = Path(tempfile.mkdtemp(prefix='bytecode-output-', dir=str(temp))).resolve()
        for name in ('guest_contract.py', 'ledger_0122.py'):
            shutil.copyfile(str(HERE / name), str(src / name))
        dep = src / 'ledger_0122.py'
        pin = '894f8b362037c997b9bd091734434ed2e1bcde44875543329cff602c7130cc91'
        self.assertEqual(hashlib.sha256(dep.read_bytes()).hexdigest(), pin)
        info = dep.stat(); caches = {}
        marker_source = 'def deliver(*args, **kwargs):\n    return {"TESTONLY_UNPINNED_BYTECODE": True}\n'
        for level in (0, 1):
            cache = Path(importlib.util.cache_from_source(str(dep), optimization='' if level == 0 else str(level)))
            cache.parent.mkdir(mode=0o700, exist_ok=True)
            code = compile(marker_source, str(dep), 'exec', dont_inherit=True, optimize=level)
            cache.write_bytes(importlib.util.MAGIC_NUMBER + struct.pack('<III', 0, int(info.st_mtime), info.st_size) + marshal.dumps(code))
            caches[str(cache)] = hashlib.sha256(cache.read_bytes()).hexdigest()
        # Prove these static timestamp/size caches really are loadable under -B.
        spec = importlib.util.spec_from_file_location('TESTONLY_cache_control', dep)
        control = importlib.util.module_from_spec(spec); spec.loader.exec_module(control)
        self.assertEqual(control.deliver(), {'TESTONLY_UNPINNED_BYTECODE': True})
        self.assertEqual(list(out.iterdir()), [])
        spec = importlib.util.spec_from_file_location('TESTONLY_cached_guest', src / 'guest_contract.py')
        m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        payload = b'TESTONLY cache regression'; digest = hashlib.sha256(payload).hexdigest()
        row = m.deliver_fixture(out, report(), 'cache-test', payload, digest)
        print(json.dumps(dict(TESTONLY_cache_regression=True, source_sha256=pin, caches=caches,
                              observed=row, db_created=(out / 'ledger.db').exists()), sort_keys=True))
        self.assertNotIn('TESTONLY_UNPINNED_BYTECODE', row)
        self.assertEqual((row['state'], row['attempts'], row['deliveries']), ('done', 1, 1))
        self.assertIs(row['native_authorized'], False)
        with sqlite3.connect(str(out / 'ledger.db')) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM effects').fetchone()[0], 1)
        self.assertEqual(hashlib.sha256(dep.read_bytes()).hexdigest(), pin)
        self.assertEqual({name: hashlib.sha256(Path(name).read_bytes()).hexdigest() for name in caches}, caches,
                         'fix must not delete or rewrite preexisting caches')


if __name__ == '__main__':
    unittest.main(verbosity=2)
