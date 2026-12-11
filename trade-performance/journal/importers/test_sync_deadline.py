"""Offline process controls; only private fake stages are executed."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent


class WrapperDeadlineTest(unittest.TestCase):
    def test_import_hang_is_bounded_and_never_starts_worker(self):
        self._hang('bingx')

    def test_worker_hang_is_bounded_nonzero(self):
        self._hang('review')

    def _hang(self, stage):
        import time
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / 'journal/importers'
            target.mkdir(parents=True)
            shutil.copyfile(HERE / 'run_mexc_sync.sh', target / 'run_mexc_sync.sh')
            calls = root / 'calls'
            budgets = root / 'budgets'
            # Test boundary scales only elapsed time, preserving canonical stage argv.
            (target / 'sync_deadline.py').write_text(
                'import sys,importlib.util\n'
                'with open('+repr(str(budgets))+',"a") as f: f.write(sys.argv[1]+"\\n")\n'
                's=importlib.util.spec_from_file_location("deadline",'+repr(str(HERE / 'sync_deadline.py'))+')\n'
                'm=importlib.util.module_from_spec(s); s.loader.exec_module(m)\n'
                'sys.exit(m.run(sys.argv[2:], .8, grace=.2))\n')
            fake = root / 'fake-python'
            fake.write_text('#!/bin/sh\n'
                            'printf "%s\\n" "$2" >> '+repr(str(calls))+'\n'
                            'printf "signed-url secret\\n" >&2\n'
                            'case "$2" in *'+('bingx_api_sync.py' if stage == 'bingx' else 'auto_review.py')+') trap "" TERM; /bin/sleep 2.5;; esac\n')
            fake.chmod(0o700)
            start = time.monotonic()
            result = subprocess.run(['/bin/bash', str(target / 'run_mexc_sync.sh')],
                                    env=dict(os.environ, JOURNAL_PYTHON=str(fake)),
                                    capture_output=True, text=True, timeout=5)
            elapsed = time.monotonic() - start
            self.assertEqual(result.returncode, 124, (elapsed, result.stdout, result.stderr))
            self.assertLess(elapsed, 2.5)
            self.assertGreaterEqual(elapsed, .8)
            expected_calls = [str(target / 'bingx_api_sync.py')]
            if stage == 'review':
                expected_calls.append(str(root / 'journal/review/auto_review.py'))
            self.assertEqual(calls.read_text().splitlines(), expected_calls)
            self.assertEqual(budgets.read_text(), '1200\n' if stage == 'bingx' else '1200\n1500\n')
            self.assertEqual(result.stdout, 'journal-sync failed stage='+stage+' rc=124\n')
            self.assertEqual(result.stderr, '')

    def test_scheduled_worker_has_exact_limit_one_and_quiet_success(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / 'journal/importers'
            target.mkdir(parents=True)
            shutil.copyfile(HERE / 'run_mexc_sync.sh', target / 'run_mexc_sync.sh')
            if (HERE / 'sync_deadline.py').exists():
                shutil.copyfile(HERE / 'sync_deadline.py', target / 'sync_deadline.py')
            fake = root / 'fake-python'
            calls = root / 'calls'
            fake.write_text('#!/usr/bin/python3\nimport sys,json\n'
                            'with open('+repr(str(calls))+',"a") as f: f.write(json.dumps(sys.argv[1:])+"\\n")\n')
            fake.chmod(0o700)
            result = subprocess.run(['/bin/bash', str(target / 'run_mexc_sync.sh')],
                                    env=dict(os.environ, JOURNAL_PYTHON=str(fake)),
                                    capture_output=True, text=True, timeout=5)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            argv = [json.loads(line) for line in calls.read_text().splitlines()]
            self.assertEqual(argv, [['-B', str(target / 'bingx_api_sync.py')],
                                   ['-B', str(root / 'journal/review/auto_review.py'), '--limit', '1']])
            self.assertEqual(result.stdout + result.stderr, '')


class ProcessDeadlineTest(unittest.TestCase):
    def test_denied_kill_after_leader_exit_is_generic_125_not_clean_timeout(self):
        import fcntl
        import signal
        import time
        for wrapper in (False, True):
            with self.subTest(wrapper=wrapper), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                lock, ready, group = [root / name for name in ('lock', 'ready', 'group')]
                denied = root / 'denied'
                calls = root / 'calls'
                fake = root / 'fake-python'
                fake.write_text(
                    '#!/usr/bin/python3\nimport os,sys,time,signal,fcntl,pathlib\n'
                    'with open('+repr(str(calls))+',"a") as f: f.write(sys.argv[2]+"\\n")\n'
                    'print("synthetic secret signed-url", flush=True)\n'
                    'print("synthetic secret signed-url",file=sys.stderr,flush=True)\n'
                    'pathlib.Path('+repr(str(group))+').write_text(str(os.getpid()))\n'
                    'fd=os.open('+repr(str(lock))+',os.O_CREAT|os.O_RDWR,0o600)\n'
                    'fcntl.flock(fd,fcntl.LOCK_EX)\n'
                    'if os.fork()==0:\n'
                    ' signal.signal(signal.SIGTERM,signal.SIG_IGN)\n'
                    ' pathlib.Path('+repr(str(ready))+').write_text(str(os.getpid()))\n'
                    ' time.sleep(20); os._exit(0)\n'
                    'while True: time.sleep(.02)\n')
                fake.chmod(0o700)
                # Execute the real CLI entrypoint; inject only denied KILL delivery.
                # The wrapper boundary scales its canonical timeout, not its policy argv.
                harness = root / 'cli.py'
                harness.write_text(
                    'import os,sys,signal,runpy,pathlib\n'
                    'real=os.killpg\n'
                    'def kill(pg,sig):\n'
                    ' if sig==signal.SIGKILL:\n'
                    '  pid,status=os.waitpid(pg,0)\n'
                    '  assert pid==pg and os.WIFSIGNALED(status) and os.WTERMSIG(status)==signal.SIGTERM\n'
                    '  pathlib.Path('+repr(str(denied))+').write_text(str(pid))\n'
                    '  raise PermissionError("synthetic secret denied KILL")\n'
                    ' return real(pg,sig)\n'
                    'os.killpg=kill\n'
                    'sys.argv[1]="1.5"\n'
                    'runpy.run_path('+repr(str(HERE / 'sync_deadline.py'))+',run_name="__main__")\n')
                if wrapper:
                    target = root / 'journal/importers'
                    target.mkdir(parents=True)
                    shutil.copyfile(HERE / 'run_mexc_sync.sh', target / 'run_mexc_sync.sh')
                    shutil.copyfile(harness, target / 'sync_deadline.py')
                    command = ['/bin/bash', str(target / 'run_mexc_sync.sh')]
                else:
                    command = [sys.executable, '-B', str(harness), '.8', str(fake), '-B', 'owned-import']
                outsider = subprocess.Popen(['/bin/sleep', '20'], start_new_session=True)
                try:
                    start = time.monotonic()
                    result = subprocess.run(command, env=dict(os.environ, JOURNAL_PYTHON=str(fake)),
                                            capture_output=True, timeout=9)
                    elapsed = time.monotonic() - start
                    self.assertTrue(ready.exists(), 'real descendant must hold inherited lock')
                    self.assertEqual(denied.read_text(), group.read_text(), 'TERM must exit/reap leader before denied KILL')
                    with lock.open('r+') as stream:
                        with self.assertRaises(BlockingIOError):
                            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    self.assertIsNone(outsider.poll(), 'unrelated group must survive')
                    self.assertLess(elapsed, 8)
                    self.assertEqual(calls.read_text().splitlines(),
                                     [str(root / 'journal/importers/bingx_api_sync.py')] if wrapper else ['owned-import'])
                    self.assertEqual(result.returncode, 125, 'denied cleanup must not claim clean timeout124')
                    self.assertEqual(result.stdout, b'journal-sync failed stage=bingx rc=125\n' if wrapper else b'')
                    self.assertEqual(result.stderr, b'')
                finally:
                    # No injection remains here: clean only this fixture's owned group.
                    if group.exists():
                        try:
                            os.killpg(int(group.read_text()), signal.SIGKILL)
                        except ProcessLookupError:
                            pass
                    outsider.terminate()
                    outsider.wait(timeout=2)
                    if ready.exists():
                        deadline = time.monotonic() + 2
                        pid = int(ready.read_text())
                        while True:
                            try:
                                os.kill(pid, 0)
                            except ProcessLookupError:
                                break
                            if time.monotonic() >= deadline:
                                self.fail('owned descendant still present after real teardown')
                            time.sleep(.02)
                        with lock.open('r+') as stream:
                            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_genuine_missing_group_remains_benign_timeout_124(self):
        import signal
        from unittest.mock import patch
        import sync_deadline as d
        real = os.killpg
        def gone(pg, sig):
            if sig == signal.SIGKILL:
                # The real owned leader is already gone, and has no descendants.
                os.waitpid(pg, 0)
                raise ProcessLookupError('owned group genuinely gone')
            return real(pg, sig)
        with patch.object(d.os, 'killpg', side_effect=gone):
            self.assertEqual(d.run([sys.executable, '-B', '-c', 'import time; time.sleep(8)'],
                                   .8, grace=.2), 124)

    def test_nonfinite_or_nonpositive_deadline_is_rejected_without_spawn(self):
        with tempfile.TemporaryDirectory() as tmp:
            marker = Path(tmp) / 'spawned'
            for seconds in ('nan', 'inf', '0', '-1'):
                with self.subTest(seconds=seconds):
                    result = subprocess.run([sys.executable, '-B', str(HERE / 'sync_deadline.py'),
                                             seconds, sys.executable, '-B', '-c',
                                             'from pathlib import Path; Path('+repr(str(marker))+').touch()'],
                                            capture_output=True, timeout=4)
                    self.assertEqual(result.returncode, 125)
                    self.assertEqual(result.stdout + result.stderr, b'')
                    self.assertFalse(marker.exists())

    def test_normal_exit_codes_and_redacted_failures_and_quiet_success(self):
        for rc in (0, 7, 9):
            with self.subTest(rc=rc):
                result = subprocess.run([sys.executable, '-B', str(HERE / 'sync_deadline.py'),
                                         '2', sys.executable, '-B', '-c',
                                         'import sys; print("secret signed URL",file=sys.stderr); '
                                         + ('print("secret signed URL"); ' if rc else '')
                                         + 'sys.exit('+str(rc)+')'],
                                        capture_output=True, timeout=4)
                self.assertEqual(result.returncode, rc)
                self.assertEqual(result.stdout + result.stderr, b'')

    def test_success_receipt_is_preserved(self):
        result = subprocess.run([sys.executable, '-B', str(HERE / 'sync_deadline.py'),
                                 '2', sys.executable, '-B', '-c',
                                 'print("journal-review done=1 failed=0")'],
                                capture_output=True, timeout=4)
        self.assertEqual(result.returncode, 0)
        self.assertEqual(result.stdout, b'journal-review done=1 failed=0\n')
        self.assertEqual(result.stderr, b'')

    def test_budget_fits_default_scheduler_with_bounded_reap_and_no_pipe_drain(self):
        import ast
        tree = ast.parse((HERE / 'sync_deadline.py').read_text())
        run = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'run')
        grace = ast.literal_eval(run.args.defaults[-1])
        self.assertEqual(grace, 5)
        # Two stages, TERM grace + bounded wait each; stdout is a regular temporary
        # file, not a pipe whose EOF could be held open by a descendant.
        self.assertLess(1200 + 1500 + 4 * grace, 3600)
        text = (HERE / 'sync_deadline.py').read_text()
        self.assertNotIn('subprocess.PIPE', text)
        self.assertIn('output.read(4096)', text)

    def test_timed_out_running_job_is_durable_and_retryable_after_lock_release(self):
        import time
        review = HERE.parent / 'review'
        sys.path.insert(0, str(review))
        import auto_review as a
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / 'state'
            ready = Path(tmp) / 'ready'
            lock = Path(tmp) / 'lock'
            code = ('import sys,time,signal; from pathlib import Path; '
                    'signal.signal(signal.SIGTERM,signal.SIG_IGN); '
                    'sys.path.insert(0,'+repr(str(review))+'); import auto_review as a\n'
                    'class Store:\n'
                    ' def matches(self,j): return True\n'
                    ' def receipt(self,j): return False\n'
                    ' def prepare(self,j): pass\n'
                    ' def fail(self,j): pass\n'
                    'def hang(j):\n'
                    ' Path(sys.argv[2]).touch(); time.sleep(8); return 0\n'
                    'with a.guard(Path(sys.argv[3])):\n'
                    ' q=a.Queue(Path(sys.argv[1])); s={"id":"t"}; q.scan([s],seeds={"t"}); '
                    'a.process(q,Store(),[s],hang,now=0)\n')
            launcher = ('import sys; sys.path.insert(0,'+repr(str(HERE))+'); '
                        'import sync_deadline as d; sys.exit(d.run(sys.argv[1:], 1.2, grace=.2))')
            result = subprocess.run([sys.executable, '-B', '-c', launcher, sys.executable,
                                     '-B', '-c', code, str(state), str(ready), str(lock)],
                                    capture_output=True, timeout=4)
            self.assertEqual(result.returncode, 124, result.stderr)
            self.assertTrue(ready.exists(), 'must kill a running job, not just Python startup')
            with a.guard(lock) as fd:
                self.assertIsNotNone(fd)
                q = a.Queue(state)
                try:
                    self.assertEqual(q.jobs()[0]['status'], 'running')
                    class Store:
                        ok = False
                        def matches(self, j): return True
                        def receipt(self, j): return self.ok
                        def prepare(self, j): pass
                        def fail(self, j): pass
                    store = Store()
                    def finish(job):
                        store.ok = True
                        return 0
                    self.assertEqual(a.process(q, store, [{'id': 't'}], finish, now=1000), (1, 0))
                    self.assertEqual(q.jobs()[0]['status'], 'done')
                finally:
                    q.close()

    def test_timeout_kills_term_ignoring_descendant_releases_lock_not_other_group(self):
        import fcntl
        import signal
        import time
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            lock = root / 'lock'
            ready = root / 'ready'
            group = root / 'group'
            fake = root / 'tree.py'
            fake.write_text(
                'import os,sys,time,signal,fcntl,pathlib\n'
                'pathlib.Path(sys.argv[3]).write_text(str(os.getpid()))\n'
                'fd=os.open(sys.argv[1],os.O_CREAT|os.O_RDWR,0o600)\n'
                'fcntl.flock(fd,fcntl.LOCK_EX)\n'
                'if os.fork()==0:\n'
                ' signal.signal(signal.SIGTERM,signal.SIG_IGN)\n'
                ' pathlib.Path(sys.argv[2]).write_text(str(os.getpid()))\n'
                ' time.sleep(8); os._exit(0)\n'
                'while True: time.sleep(.02)\n')
            outsider = subprocess.Popen([sys.executable, '-B', '-c', 'import time; time.sleep(8)'],
                                        start_new_session=True, stdout=subprocess.DEVNULL,
                                        stderr=subprocess.DEVNULL)
            code = ('import sys; sys.path.insert(0,'+repr(str(HERE))+'); '
                    'import sync_deadline as d; sys.exit(d.run(sys.argv[1:], .8, grace=.2))')
            try:
                start = time.monotonic()
                result = subprocess.run([sys.executable, '-B', '-c', code, sys.executable,
                                         '-B', str(fake), str(lock), str(ready), str(group)],
                                        capture_output=True, timeout=4)
                elapsed = time.monotonic() - start
                self.assertEqual(result.returncode, 124)
                self.assertTrue(ready.exists(), 'descendant must actually acquire inherited lock')
                self.assertGreaterEqual(elapsed, .8)
                self.assertLess(elapsed, 2.5)
                self.assertEqual(result.stdout + result.stderr, b'')
                self.assertIsNone(outsider.poll(), 'unrelated process group was terminated')
                with lock.open('r+') as stream:
                    deadline = time.monotonic() + 1
                    while True:
                        try:
                            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
                            break
                        except BlockingIOError:
                            if time.monotonic() >= deadline:
                                self.fail('model-retry lock still held by timed-out descendant')
                            time.sleep(.02)
            finally:
                if group.exists():
                    try:
                        os.killpg(int(group.read_text()), signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                outsider.terminate()
                outsider.wait(timeout=2)


if __name__ == '__main__':
    unittest.main()
