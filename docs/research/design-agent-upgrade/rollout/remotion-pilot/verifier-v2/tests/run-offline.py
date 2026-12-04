"""Mandatory source-only CI: mocks/pure imports, never native acceptance.

Requires the independently explicit MOTION_DEPS and SDK profiles. All children
receive a fresh fixture HOME, canonical private scratch and scrubbed environment.
"""
import os
for key in list(os.environ):
    if key.startswith('GIT_') or key in ('PYTHONPATH', 'NODE_PATH', 'NODEPATH'):
        os.environ.pop(key, None)
from pathlib import Path
import json
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[7]
ROLLOUT = 'docs/research/design-agent-upgrade/rollout/'
NODE_TESTS = (
    ROLLOUT + 'motion-product-pilot/native-hidden.test.mjs',
    ROLLOUT + 'motion-product-pilot/guard.test.mjs',
    ROLLOUT + 'motion-product-pilot/policy.test.mjs',
    ROLLOUT + 'remotion-pilot/verifier-v2/tests/observer.test.mjs',
    ROLLOUT + 'remotion-pilot/verifier-v2/tests/independent-observer.test.mjs',
    ROLLOUT + 'remotion-pilot/contract.test.mjs',
    ROLLOUT + 'remotion-pilot/runner.test.mjs',
)
PYTHON_TESTS = tuple(ROLLOUT + 'remotion-pilot/verifier-v2/tests/' + name for name in (
    'test_portability.py', 'test_offline_helpers.py', 'test_regression.py',
))


def main():
    node = shutil.which('node')
    if not node:
        raise RuntimeError('node required on PATH')
    for key in ('MOTION_DEPS', 'SDK', 'TMPDIR', 'TMP', 'TEMP'):
        value = os.environ.get(key)
        if not value or not Path(value).is_absolute() or not Path(value).is_dir():
            raise RuntimeError(key + ': existing absolute directory required')
    deps = Path(os.environ['MOTION_DEPS']).resolve()
    sdk = Path(os.environ['SDK']).resolve()
    if sdk != deps / 'node_modules/playwright-core':
        raise RuntimeError('SDK must be the explicit MOTION_DEPS/node_modules/playwright-core')
    if json.loads((sdk / 'package.json').read_text())['version'] != '1.65.1':
        raise RuntimeError('SDK pinned playwright-core 1.65.1 required')
    for name in NODE_TESTS + PYTHON_TESTS:
        if not (ROOT / name).is_file():
            raise RuntimeError('required offline resource missing: ' + name)
    for name in ('regression-hook.mjs', 'offline-hook.mjs'):
        if not Path(__file__).with_name(name).is_file():
            raise RuntimeError('required offline resource missing: ' + name)
    if not (sdk / 'lib/coreBundle.js').is_file():
        raise RuntimeError('required SDK coreBundle.js missing')
    # The outer fixture is disposable even when the runner HOME is real.
    with tempfile.TemporaryDirectory(prefix='design-offline-', dir=Path(os.environ['TMPDIR']).resolve()) as temp:
        owned = Path(temp).resolve()
        home = owned / 'home'
        scratch = home / '.hermes/cache/scratch'
        scratch.mkdir(parents=True)
        tmp = scratch / 'tmp'
        tmp.mkdir()
        env = {k: v for k, v in os.environ.items() if not k.startswith(('GIT_', 'MOTION_', 'DIAGNOSTIC_', 'TEST_')) and k not in (
            'PYTHONPATH', 'NODE_PATH', 'NODEPATH', 'NODE_OPTIONS', 'SDK',
        )}
        env.update(HOME=str(home), TMPDIR=str(tmp), TMP=str(tmp), TEMP=str(tmp),
                   MOTION_DEPS=str(deps), SDK=str(sdk), PYTHONDONTWRITEBYTECODE='1',
                   PLAYWRIGHT_BROWSERS_PATH=str(owned / 'NO_BROWSER_INSTALLED'),
                   PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD='1')
        print(json.dumps({'python': sys.version, 'pythonExecutable': sys.executable,
                          'nodeExecutable': node, 'MOTION_DEPS': str(deps), 'SDK': str(sdk),
                          'coverage': 'OFFLINE_FIXTURES_ONLY', 'nativeAcceptance': False}), flush=True)
        subprocess.run([node, '--version'], env=env, check=True)
        subprocess.run([node, '--test', '--test-reporter=tap', *NODE_TESTS], cwd=ROOT, env=env, check=True)
        for mode in ((), ('-O',), ('-OO',)):
            for name in PYTHON_TESTS:
                print(json.dumps({'suite': name, 'mode': list(mode)}), flush=True)
                subprocess.run([sys.executable, '-I', '-B', *mode, str(ROOT / name)], cwd=ROOT, env=env, check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
