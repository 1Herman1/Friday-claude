"""Static normative routing/closure contracts, NOT tool auth or model/runtime proof."""
import hashlib
import json
from pathlib import Path
import tempfile
import shutil
import tomllib
import unittest

ROOT = Path(__file__).resolve().parents[2]
ROLES = ('motion-curator', 'media-generator', 'design-department')
WORKFLOW = 'docs/core/code-video-handoff.md'
PILOT = 'docs/research/design-agent-upgrade/rollout/remotion-pilot/'
ROUTE = '## R8: три результата, не три новых агента'
CLAUSES = ('LIVE_UI', 'CODE_VIDEO', 'NEURAL_MEDIA', WORKFLOW,
           'Figma', 'Canva', 'BLOCKED', 'brand-guard')


def check(root):
    """Fail closed on missing reachable instructions, prompt drift or pilot closure."""
    errors = []
    def need(text, tokens, label):
        for token in tokens:
            if token not in text:
                errors.append(label + ': missing ' + token)
    def read(path):
        p = root / path
        if not p.is_file():
            errors.append('missing file: ' + path)
            return ''
        return p.read_text()
    main = read('.codex/CODEX.md')
    # Must be on the primary invocation path, not merely the trailing catalogue.
    start = main.find('## Команды')
    end = main.find('## Рабочие процессы', start)
    need(main[start:end], (WORKFLOW, 'CODE_VIDEO', 'media-generator', 'motion-curator'), 'main command route')
    config = tomllib.loads(read('.codex/config.toml'))
    for name in ROLES:
        md = read('.codex/agents/design/' + name + '.md')
        native = tomllib.loads(read('.codex/agents/' + name + '.toml'))
        body = md.split('\n', 1)[-1].strip()
        if native.get('developer_instructions', '').strip() != body:
            errors.append(name + ': MD/TOML parity')
        need(md[md.find(ROUTE):] if ROUTE in md else '', CLAUSES, name)
        entry = config.get('agents', {}).get(name, {})
        if entry.get('config_file') != 'agents/' + name + '.toml':
            errors.append(name + ': registry path')
        if entry.get('description') != native.get('description'):
            errors.append(name + ': description parity')
        if name == 'motion-curator':
            need(entry.get('description', ''), ('anime.js', 'Remotion', 'явному'), 'motion discovery')
    wf = read(WORKFLOW)
    need(wf, ('LIVE_UI', 'CODE_VIDEO', 'NEURAL_MEDIA', 'media-generator', 'motion-curator',
              'brand-guard', 'не fallback', 'non-commercial', 'staff count', 'UNKNOWN',
              'Figma', 'Canva', 'BLOCKED', 'discovery', 'auth', 'draft',
              'structured write', 'readback', 'export', 'visual check',
              'не native Codex IDE', 'owner acceptance'), 'workflow gates')
    for file in ('README.md', 'REMOTION-LICENSE.md', 'render.mjs', 'Composition.tsx',
                 'contract.mjs', 'native.mjs', 'output-guard.mjs', 'package.json',
                 'package-lock.json', 'native.test.mjs', 'review-frames.py'):
        need(wf, (PILOT + file,), 'workflow pilot link')
        read(PILOT + file)
    # Preserve the accepted folder loader, including transitive imports, without
    # rewriting its historical status, aliases or source manifest.
    manifest = read(PILOT + 'evidence-manifest.json')
    if manifest:
        for relative, identity in json.loads(manifest)['source'].items():
            if Path(relative).name != relative:
                continue  # adjacent historical report is not a loader input
            dependency = root / PILOT / relative
            if not dependency.is_file():
                errors.append('missing pilot closure: ' + relative)
            elif hashlib.sha256(dependency.read_bytes()).hexdigest() != identity['sha256']:
                errors.append('changed accepted pilot source: ' + relative)
    # Current verifier is a separate revision, never a rewrite of historical18.
    current = PILOT + 'verifier-v2/'
    need(wf, (current + 'README.md', 'authoritative for new playback checks',
              'historical recipe', 'not current verifier permission'), 'versioned route')
    guide = read(current + 'README.md')
    need(guide, ('runtimeApproval=false', 'validPairs=0', 'UNKNOWN',
                 'not approved for future verifier use', 'candidate-playback.mjs',
                 'diagnostic-playback.mjs', '--config', '--admission', '--output',
                 'tests/test_portability.py', 'source-manifest.json'), 'versioned recipe')
    receipt = root / PILOT / 'evidence-manifest.json'
    if receipt.is_file() and hashlib.sha256(receipt.read_bytes()).hexdigest() != '85962faf83f7fbfc4a68c6eea5e22d6d74747ad5c31547495d71824c9bdc4503':
        errors.append('historical receipt changed')
    source_manifest = read(current + 'source-manifest.json')
    if source_manifest:
        data = json.loads(source_manifest)
        need(json.dumps(data), ('PASS_SOURCE_OFFLINE', 'runtimeApproval', 'accepted6'), 'source provenance')
        if data.get('runtimeApproval') is not False:
            errors.append('source manifest grants runtime')
        if len(data.get('accepted6', {})) != 6:
            errors.append('accepted6 cardinality')
        expected = {'candidate-playback.mjs', 'diagnostic-playback.mjs', 'diagnostic-observer.mjs',
                    'fresh-output.mjs', 'process-attestation.mjs', 'run-ab.py', 'README.md',
                    'accepted-review.json', 'tests/test_portability.py', 'tests/observer.test.mjs',
                    'tests/independent-observer.test.mjs', 'tests/test_offline_helpers.py', 'tests/offline-hook.mjs',
                    'tests/test_regression.py', 'tests/regression-hook.mjs',
                    'tests/run-offline.py', 'tests/README.md'}
        if set(data.get('source', {})) != expected:
            errors.append('versioned source exact closure')
        for relative, identity in data.get('source', {}).items():
            if Path(relative).is_absolute() or '..' in Path(relative).parts:
                errors.append('unsafe versioned manifest path'); continue
            dependency = root / current / relative
            if not dependency.is_file() or dependency.is_symlink():
                errors.append('missing versioned closure: ' + relative)
            elif hashlib.sha256(dependency.read_bytes()).hexdigest() != identity['sha256']:
                errors.append('changed versioned source: ' + relative)
        review = root / current / 'accepted-review.json'
        if review.is_file():
            if hashlib.sha256(review.read_bytes()).hexdigest() != 'b3b588c6c93ca6c0cb7d19fb4b7727342401939a32eb1b66a671cd6fdccb5222':
                errors.append('accepted review changed')
            elif data.get('accepted6') != json.loads(review.read_text())['sourceHashes']:
                errors.append('accepted6 provenance changed')
        if len([r for r in json.loads(manifest)['source'] if Path(r).name == r]) != 18:
            errors.append('historical18 cardinality')
    license_text = read(PILOT + 'REMOTION-LICENSE.md')
    need(license_text, ('evaluating whether Remotion is a good fit, and are not yet using it in a commercial way',), 'published SDK license')
    return errors


class RoutingContractTests(unittest.TestCase):
    def test_published_instruction_closure(self):
        self.assertEqual(check(ROOT), [])

    def test_reject_unexpected_extra_manifest_entry(self):
        def mutate(file):
            data = json.loads(file.read_text())
            shutil.copyfile(file.with_name('README.md'), file.with_name('TEST_ONLY-extra.md'))
            data['source']['TEST_ONLY-extra.md'] = dict(data['source']['README.md'])
            file.write_text(json.dumps(data))
        self.mutant(PILOT + 'verifier-v2/source-manifest.json', mutate=mutate,
                    expected_error='versioned source exact closure')

    def mutant(self, path, old=None, new='', *, mutate=None, expected_error=None):
        # Gitless disposable fixtures: no real HOME/.git or environment donation.
        with tempfile.TemporaryDirectory(prefix='code-video-contract-') as temp:
            target = Path(temp) / 'ROOT'
            target.mkdir()
            (Path(temp) / 'HOME').mkdir()
            (target / '.git').mkdir()
            for relative in ('.codex/CODEX.md', '.codex/config.toml', WORKFLOW):
                dest = target / relative
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / relative, dest)
            for name in ROLES:
                for relative in ('.codex/agents/design/' + name + '.md',
                                 '.codex/agents/' + name + '.toml'):
                    dest = target / relative
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(ROOT / relative, dest)
            shutil.copytree(ROOT / PILOT, target / PILOT)
            self.assertEqual(check(target), [])
            file = target / path
            if mutate is not None:
                mutate(file)
            elif old is None:
                file.unlink()
            else:
                text = file.read_text()
                self.assertIn(old, text)
                file.write_text(text.replace(old, new))
            errors = check(target)
            self.assertTrue(errors, 'mutant escaped: ' + path)
            if expected_error is not None:
                self.assertIn(expected_error, errors)


def negative(path, old=None, new='', **kwargs):
    def test(self):
        self.mutant(path, old, new, **kwargs)
    return test


def manifest_negative(change, expected_error):
    def mutate(file):
        data = json.loads(file.read_text())
        change(data['source'])
        file.write_text(json.dumps(data))
    return negative(PILOT + 'verifier-v2/source-manifest.json',
                    mutate=mutate, expected_error=expected_error)


def changed_source(file):
    file.write_bytes(file.read_bytes() + b'\nTEST_ONLY changed source\n')


def symlink_source(file):
    original = file.with_name(file.name + '.TEST_ONLY-original')
    file.rename(original)
    file.symlink_to(original.name)


# Explicit reviewed additions, independent of the manifest being checked.
for entry in ('tests/test_regression.py', 'tests/regression-hook.mjs',
              'tests/run-offline.py', 'tests/README.md'):
    name = entry.replace('/', '_').replace('.', '_').replace('-', '_')
    path = PILOT + 'verifier-v2/' + entry
    for kind, mutate, error in (
            ('missing', None, 'missing versioned closure: ' + entry),
            ('changed', changed_source, 'changed versioned source: ' + entry),
            ('symlink', symlink_source, 'missing versioned closure: ' + entry)):
        setattr(RoutingContractTests, 'test_reject_' + kind + '_' + name,
                negative(path, mutate=mutate, expected_error=error))
    setattr(RoutingContractTests, 'test_reject_missing_manifest_' + name,
            manifest_negative(lambda source, entry=entry: source.pop(entry),
                              'versioned source exact closure'))

for name, entry, error in (
        ('traversal_manifest_entry', '../TEST_ONLY-outside.md', 'unsafe versioned manifest path'),
        ('absolute_manifest_entry', '/TEST_ONLY-outside.md', 'unsafe versioned manifest path')):
    def add_entry(source, entry=entry):
        source[entry] = dict(source['README.md'])
    setattr(RoutingContractTests, 'test_reject_' + name,
            manifest_negative(add_entry, error))


MUTANTS = {
    'current_route': (WORKFLOW, PILOT + 'verifier-v2/README.md', 'missing-current.md'),
    'current_guard': (PILOT + 'verifier-v2/fresh-output.mjs',),
    'current_observer': (PILOT + 'verifier-v2/diagnostic-observer.mjs',),
    'current_provenance': (PILOT + 'verifier-v2/source-manifest.json',),
    'historical_playback': (PILOT + 'playback.mjs', 'headless:true', 'headless:false'),
    'historical_readme': (PILOT + 'README.md', 'bounded independent', 'CHANGED'),
    'historical_receipt': (PILOT + 'evidence-manifest.json', 'LOCALLY_OUTPUT_VERIFIED_PENDING_INDEPENDENT_REVIEW', 'CHANGED'),
    'main_link': ('.codex/CODEX.md', WORKFLOW, 'missing-handoff.md'),
    'registry_discovery': ('.codex/config.toml', 'Remotion', 'REMOVED'),
    'workflow_absent': (WORKFLOW,),
    'pilot_dependency': (PILOT + 'native.mjs',),
    'transitive_pilot_dependency': (PILOT + 'progression.mjs',),
    'modified_pilot_dependency': (PILOT + 'Composition.tsx', 'useCurrentFrame', 'REMOVED'),
    'pilot_license': (PILOT + 'REMOTION-LICENSE.md',),
    'license_gate': (WORKFLOW, 'non-commercial', 'REMOVED'),
    'staff_gate': (WORKFLOW, 'staff count', 'REMOVED'),
    'auth_gate': (WORKFLOW, 'auth', 'REMOVED'),
    'readback_gate': (WORKFLOW, 'readback', 'REMOVED'),
    'fallback_gate': (WORKFLOW, 'не fallback', 'REMOVED'),
    'native_claim_boundary': (WORKFLOW, 'не native Codex IDE', 'REMOVED'),
}
for role in ROLES:
    MUTANTS['md_route_' + role.replace('-', '_')] = (
        '.codex/agents/design/' + role + '.md', 'CODE_VIDEO', 'REMOVED')
    MUTANTS['toml_route_' + role.replace('-', '_')] = (
        '.codex/agents/' + role + '.toml', 'CODE_VIDEO', 'REMOVED')
for name, args in MUTANTS.items():
    setattr(RoutingContractTests, 'test_reject_' + name, negative(*args))


if __name__ == '__main__':
    unittest.main()
