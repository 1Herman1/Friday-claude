"""Offline workflow contract; not a YAML parser or proof of Actions execution."""
from pathlib import Path
import re
import unittest
import tempfile
from unittest.mock import patch


PILOT = 'docs/research/design-agent-upgrade/rollout/motion-pilot'
ACTIONS = (
    'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
    'actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1',
    'actions/setup-python@6d4fd22b20465ccc0f7354476588e8df7c9ca0e0',
    'actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9',
)
OWNED_EXPORT = 'printf \'TMPDIR=%s\\nTMP=%s\\nTEMP=%s\\nMOTION_DEPS=%s\\nPLAYWRIGHT_BROWSERS_PATH=%s\\nMOTION_EVIDENCE=%s\\n\' "$TMPDIR" "$TMPDIR" "$TMPDIR" "$MOTION_DEPS" "$PLAYWRIGHT_BROWSERS_PATH" "$TMPDIR/motion-evidence" >> "$GITHUB_ENV"'
OWNED_STEP = (
    '      - name: Owned temporary directory\n'
    '        env:\n'
    '          TMPDIR: ${{ runner.temp }}/design-ci-owned\n'
    '          MOTION_DEPS: ${{ runner.temp }}/design-ci-owned/motion-deps\n'
    '          PLAYWRIGHT_BROWSERS_PATH: ${{ runner.temp }}/design-ci-owned/browsers\n'
    '        run: |\n'
    '          mkdir -p "$TMPDIR" "$HOME/.hermes/cache/scratch"\n'
    '          touch "$TMPDIR/motion-start"\n'
    f'          {OWNED_EXPORT}\n'
)
COMMANDS = (
    'mkdir -p "$TMPDIR" "$HOME/.hermes/cache/scratch"',
    OWNED_EXPORT,
    'python .codex/scripts/selftest.py',
    'python .codex/scripts/sync-roles.py',
    "python -m unittest discover -s .codex/scripts -p 'test_*.py' -v",
    'node --test .codex/scripts/test-design-lint.mjs .codex/scripts/test-design-library.mjs .codex/scripts/test-motion-dependency-isolation.mjs .codex/scripts/test-motion-observation.mjs .codex/scripts/test-motion-inertia.mjs',
    'mkdir -p "$MOTION_DEPS"',
    f'cp {PILOT}/dependencies.package.json "$MOTION_DEPS/package.json"',
    f'cp {PILOT}/dependencies.lock.json "$MOTION_DEPS/package-lock.json"',
    'npm ci --prefix "$MOTION_DEPS" --ignore-scripts --no-audit --no-fund',
    'node "$MOTION_DEPS/node_modules/playwright-core/cli.js" install --with-deps chromium',
    'test -x "$MOTION_BROWSER"',
    'printf \'MOTION_BROWSER=%s\\n\' "$MOTION_BROWSER" >> "$GITHUB_ENV"',
    'node .codex/scripts/test-motion-template.mjs --integration',
)


ARTIFACT_STEPS = '      - name: Collect bounded motion JSON evidence\n        if: ${{ always() }}\n        run: |\n          if [[ -z "${MOTION_EVIDENCE:-}" || ! -f "$TMPDIR/motion-start" ]]; then\n            printf \'::warning::Motion evidence directory was not initialized; no receipt available.\\n\'\n            exit 0\n          fi\n          receipts=0\n          for run in "$HOME"/.hermes/cache/scratch/motion-run-*; do\n            [[ -d "$run" && ! -L "$run" ]] || continue\n            for name in receipt.json diagnostics.json; do\n              file="$run/$name"\n              if [[ -f "$file" && ! -L "$file" && "$file" -nt "$TMPDIR/motion-start" ]]; then\n                destination="$MOTION_EVIDENCE/$(basename "$run")"\n                mkdir -p "$destination"\n                cp -- "$file" "$destination/$name"\n                if [[ "$name" == receipt.json ]]; then receipts=$((receipts + 1)); fi\n              fi\n            done\n          done\n          if [[ "$receipts" == 0 ]]; then\n            printf \'::warning::No fresh motion receipt.json (diagnostics may exist); primary test status is unchanged.\\n\'\n          fi\n      - name: Upload bounded motion JSON evidence\n        if: ${{ always() && env.MOTION_EVIDENCE != \'\' }}\n        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2\n        with:\n          name: motion-json-evidence\n          path: |\n            ${{ env.MOTION_EVIDENCE }}/motion-run-*/receipt.json\n            ${{ env.MOTION_EVIDENCE }}/motion-run-*/diagnostics.json\n          if-no-files-found: warn\n          retention-days: 3\n          include-hidden-files: false\n          overwrite: false\n'

def contract_errors(text):
    """Text guards only, not YAML or Actions expression/runtime validation."""
    errors = []
    job_env = re.search(r'(?m)^    env:\n((?:      [^\n]*\n)+)', text)
    if job_env and re.search(r'\$\{\{\s*runner\s*[.\[]', job_env.group(1)):
        errors.append('runner context is unavailable in jobs.<job_id>.env')
    if text.count(ARTIFACT_STEPS) != 1:
        errors.append('exact bounded always-run artifact evidence steps required')
    guarded_text = text.replace(ARTIFACT_STEPS, '')
    for forbidden in (
        r'(?i)secrets\s*[.\[]', r'continue-on-error\s*:', r'(?m)^\s*if\s*:',
        r'\|\|', r'pull_request', r'(?m)^\s*(?:environment|inputs|token)\s*:',
        r'--apply', r'upload-artifact', r'write-all',
    ):
        if re.search(forbidden, guarded_text):
            errors.append('forbidden construct: ' + forbidden)
    permissions = re.findall(r'(?m)^[ \t]*permissions\s*:.*$', text)
    block = re.search(r'(?m)^permissions:\n((?:  [^\n]*\n)+)', text)
    if permissions != ['permissions:']:
        errors.append('exactly one top-level permission block required')
    if not block or block.group(1) != '  contents: read\n':
        errors.append('only contents: read is allowed')
    actions = re.findall(r'(?m)^[ \t]*(?:- )?uses: (\S+)', text)
    if tuple(actions) != ACTIONS:
        errors.append('official reviewed action pins required')
    for fragment in (
        "    branches: ['claude/greeting-nnz368']\n", '  workflow_dispatch:\n',
        "      - '.github/workflows/design-regression.yml'\n",
        "      - '.codex/**'\n", "      - '.claude/**'\n", "      - 'docs/core/**'\n",
        "      - 'docs/research/design-agent-upgrade/**'\n",
        '    runs-on: ubuntu-latest\n', '    timeout-minutes: 20\n',
        '          persist-credentials: false\n', "          node-version: '24'\n",
        '          package-manager-cache: false\n', "          python-version: '3.12'\n",
        "    env:\n      PYTHONDONTWRITEBYTECODE: '1'\n    steps:\n",
        OWNED_STEP + '      - name: Selftest and readonly role sync\n',
        'process.stdout.write(req("playwright-core").chromium.executablePath())',
    ):
        if fragment not in text:
            errors.append('missing contract fragment: ' + fragment.strip())
    # Match only active run lines at this workflow's reviewed indentation.
    commands = []
    in_script = False
    for line in text.splitlines():
        if line.startswith('        run: '):
            value = line[len('        run: '):]
            in_script = value == '|'
            if not in_script:
                commands.append(value)
        elif in_script and line.startswith('          '):
            commands.append(line[10:])
        elif line.strip():
            in_script = False
    for command in COMMANDS:
        if commands.count(command) != 1:
            errors.append('required executable command: ' + command)
    invocation = 'SDK="$MOTION_DEPS/node_modules/playwright-core" python -I -B docs/research/design-agent-upgrade/rollout/remotion-pilot/verifier-v2/tests/run-offline.py'
    if commands.count(invocation) != 1:
        errors.append('mandatory explicit SDK offline invocation required')
    elif ('npm ci --prefix' not in text or 'install --with-deps chromium' not in text
          or not text.index('npm ci --prefix') < text.index(invocation) < text.index('install --with-deps chromium')):
        errors.append('offline suites must run after locked install and before browser provisioning')
    source = OFFLINE_RUNNER.read_text() if OFFLINE_RUNNER.is_file() else ''
    for fragment in (
        'native-hidden.test.mjs', 'guard.test.mjs', 'policy.test.mjs',
        'tests/observer.test.mjs', 'tests/independent-observer.test.mjs',
        'remotion-pilot/contract.test.mjs', 'remotion-pilot/runner.test.mjs',
        'test_portability.py', 'test_offline_helpers.py', 'test_regression.py',
        "'-I'", "'-B'", "'-O'", "'-OO'", "'--test-reporter=tap'",
        "'GIT_'", "'PYTHONPATH'", "'NODE_PATH'", "'NODEPATH'", "'NODE_OPTIONS'",
        'HOME=str(home)', 'TMPDIR=str(tmp)', 'TMP=str(tmp)', 'TEMP=str(tmp)',
        'MOTION_DEPS=str(deps)', 'SDK=str(sdk)', 'scratch.mkdir(parents=True)',
        "'regression-hook.mjs'", "'offline-hook.mjs'", 'check=True',
    ):
        if fragment not in source:
            errors.append('missing offline runner requirement: ' + fragment)
    return errors


ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / '.github/workflows/design-regression.yml'
OFFLINE_RUNNER = ROOT / 'docs/research/design-agent-upgrade/rollout/remotion-pilot/verifier-v2/tests/run-offline.py'


class DesignCIContractTests(unittest.TestCase):
    def test_mandatory_offline_integration(self):
        text = WORKFLOW.read_text()
        invocation = 'SDK="$MOTION_DEPS/node_modules/playwright-core" python -I -B docs/research/design-agent-upgrade/rollout/remotion-pilot/verifier-v2/tests/run-offline.py'
        self.assertIn(invocation, text)
        self.assertLess(text.index('npm ci --prefix'), text.index(invocation))
        self.assertLess(text.index(invocation), text.index('install --with-deps chromium'))

    def test_publishable_qa_c1_entrypoints(self):
        tests = ROOT / 'docs/research/design-agent-upgrade/rollout/remotion-pilot/verifier-v2/tests'
        self.assertTrue((tests / 'test_regression.py').is_file(), 'QA-C1 regression entrypoint absent')
        self.assertTrue((tests / 'regression-hook.mjs').is_file())
        self.assertTrue((tests / 'run-offline.py').is_file())
        for name in ('test_portability.py', 'test_regression.py'):
            self.assertNotIn('/usr/local/bin/node', (tests / name).read_text())

    def test_rejects_missing_offline_invocation(self):
        text = WORKFLOW.read_text()
        invocation = 'SDK="$MOTION_DEPS/node_modules/playwright-core" python -I -B docs/research/design-agent-upgrade/rollout/remotion-pilot/verifier-v2/tests/run-offline.py'
        self.assertIn(invocation, text)
        self.assertTrue(contract_errors(text.replace(invocation, ':')))

    def test_rejects_offline_after_browser_install(self):
        text = WORKFLOW.read_text()
        step = '      - name: Mandatory R5 and Remotion offline regression (no browser)\n        run: SDK="$MOTION_DEPS/node_modules/playwright-core" python -I -B docs/research/design-agent-upgrade/rollout/remotion-pilot/verifier-v2/tests/run-offline.py\n'
        self.assertIn(step, text)
        mutant = text.replace(step, '').replace('      - name: Explicit Node regression suites', step + '      - name: Explicit Node regression suites')
        self.assertTrue(contract_errors(mutant))

    def test_rejects_omitted_offline_suites_flags_and_environment_guards(self):
        source = OFFLINE_RUNNER.read_text()
        for fragment in (
            'native-hidden.test.mjs', 'guard.test.mjs', 'policy.test.mjs',
            'tests/observer.test.mjs', 'tests/independent-observer.test.mjs',
            'remotion-pilot/contract.test.mjs', 'remotion-pilot/runner.test.mjs',
            'test_portability.py', 'test_offline_helpers.py', 'test_regression.py',
            "'-I'", "'-B'", "'-O'", "'-OO'", "'--test-reporter=tap'",
            "'GIT_'", "'PYTHONPATH'", "'NODE_PATH'", "'NODEPATH'", "'NODE_OPTIONS'",
            'HOME=str(home)', 'TMPDIR=str(tmp)', 'TMP=str(tmp)', 'TEMP=str(tmp)',
            'MOTION_DEPS=str(deps)', 'SDK=str(sdk)', 'scratch.mkdir(parents=True)',
            "'regression-hook.mjs'", "'offline-hook.mjs'", 'check=True',
        ):
            with self.subTest(fragment=fragment), tempfile.TemporaryDirectory() as temp:
                self.assertIn(fragment, source)
                candidate = Path(temp) / 'runner.py'
                candidate.write_text(source.replace(fragment, 'REMOVED'))
                with patch.dict(globals(), {'OFFLINE_RUNNER': candidate}):
                    self.assertTrue(contract_errors(WORKFLOW.read_text()), fragment)

    def test_workflow_exists(self):
        self.assertTrue(WORKFLOW.is_file(), 'design regression workflow is missing')

    def test_isolated_install_precedes_node_dependency_test(self):
        text = WORKFLOW.read_text()
        self.assertLess(text.index('npm ci --prefix'), text.index('run: node --test'))
        self.assertLess(text.index('install --with-deps chromium'), text.index('run: node --test'))
        self.assertIn('mkdir -p "$TMPDIR" "$HOME/.hermes/cache/scratch"', text)

    def test_runner_context_is_not_used_in_job_env(self):
        text = WORKFLOW.read_text()
        job_env = re.search(r'(?m)^    env:\n((?:      [^\n]*\n)+)', text)
        self.assertIsNotNone(job_env)
        assert job_env is not None
        self.assertNotRegex(job_env.group(1), r'\$\{\{\s*runner\s*[.\[]',
                            'runner context is unavailable in jobs.<job_id>.env')

    def test_rejects_runner_context_in_job_env(self):
        text = WORKFLOW.read_text()
        mutant = text.replace("      PYTHONDONTWRITEBYTECODE: '1'\n",
                              "      PYTHONDONTWRITEBYTECODE: '1'\n      BAD: ${{ runner.temp }}\n")
        self.assertNotEqual(mutant, text)
        self.assertIn('runner context is unavailable in jobs.<job_id>.env',
                      contract_errors(mutant))

    def test_rejects_missing_owned_path_export(self):
        text = WORKFLOW.read_text()
        self.assertIn(OWNED_EXPORT, text)
        mutant = text.replace(OWNED_EXPORT, ':')
        self.assertIn('required executable command: ' + OWNED_EXPORT,
                      contract_errors(mutant))

    def test_workflow_contract(self):
        self.assertEqual(contract_errors(WORKFLOW.read_text()), [])

    def test_rejects_missing_inertia_unit_command(self):
        text = WORKFLOW.read_text()
        self.assertIn(' .codex/scripts/test-motion-inertia.mjs', text)
        self.assertTrue(contract_errors(text.replace(' .codex/scripts/test-motion-inertia.mjs', '')))

    def test_rejects_missing_or_broadened_failure_artifacts(self):
        text = WORKFLOW.read_text()
        self.assertIn(ARTIFACT_STEPS, text)
        for old, new in ((ARTIFACT_STEPS, ''), ('if: ${{ always() }}', 'if: failure()'),
                         ('/motion-run-*/receipt.json', '/**'),
                         ('/motion-run-*/diagnostics.json', '/**/*.png'),
                         ('retention-days: 3', 'retention-days: 90'),
                         ('if-no-files-found: warn', 'if-no-files-found: ignore')):
            with self.subTest(mutation=old):
                self.assertTrue(contract_errors(text.replace(old, new)))

    def test_rejects_unsafe_mutations(self):
        text = WORKFLOW.read_text()
        mutations = {
            'write permission': text.replace('contents: read', 'contents: write'),
            'extra permission': text.replace('contents: read', 'contents: read\n  actions: write'),
            'job override': text.replace('    runs-on:', '    permissions: write-all\n    runs-on:'),
            'persisted credentials': text.replace('persist-credentials: false', 'persist-credentials: true'),
            'implicit credentials': text.replace('          persist-credentials: false\n', ''),
            'ignored failure': text.replace('    timeout-minutes:', '    continue-on-error: true\n    timeout-minutes:'),
            'secret reference': text + '\n# ${{ secrets.EXAMPLE }}\n',
            'failure mask': text.replace('python .codex/scripts/selftest.py', 'python .codex/scripts/selftest.py || true'),
            'conditional gate': text.replace('    timeout-minutes:', '    if: failure()\n    timeout-minutes:'),
            'unpinned action': text.replace('3d3c42e5aac5ba805825da76410c181273ba90b1', 'v7'),
            'untrusted event': text.replace('  workflow_dispatch:', '  pull_request_target:\n  workflow_dispatch:'),
            'missing isolated lock': text.replace('          cp docs/research/design-agent-upgrade/rollout/motion-pilot/dependencies.lock.json "$MOTION_DEPS/package-lock.json"\n', ''),
            'root install': text.replace('npm ci --prefix "$MOTION_DEPS"', 'npm ci'),
            'missing browser env': text.replace('          printf \'MOTION_BROWSER=%s\\n\' "$MOTION_BROWSER" >> "$GITHUB_ENV"\n', ''),
        }
        for name, mutant in mutations.items():
            with self.subTest(mutation=name):
                self.assertNotEqual(mutant, text, 'mutation must actually change source')
                self.assertTrue(contract_errors(mutant), name)

    def test_rejects_missing_essential_commands(self):
        text = WORKFLOW.read_text()
        for command in (
            'python .codex/scripts/selftest.py',
            'python .codex/scripts/sync-roles.py',
            "python -m unittest discover -s .codex/scripts -p 'test_*.py' -v",
            'node --test .codex/scripts/test-design-lint.mjs .codex/scripts/test-design-library.mjs .codex/scripts/test-motion-dependency-isolation.mjs .codex/scripts/test-motion-observation.mjs .codex/scripts/test-motion-inertia.mjs',
            'node .codex/scripts/test-motion-template.mjs --integration',
            'node "$MOTION_DEPS/node_modules/playwright-core/cli.js" install --with-deps chromium',
        ):
            with self.subTest(command=command):
                self.assertIn(command, text)
                self.assertTrue(contract_errors(text.replace(command, ':')))


if __name__ == '__main__':
    unittest.main()
