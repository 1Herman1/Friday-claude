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
    license_text = read(PILOT + 'REMOTION-LICENSE.md')
    need(license_text, ('evaluating whether Remotion is a good fit, and are not yet using it in a commercial way',), 'published SDK license')
    return errors


class RoutingContractTests(unittest.TestCase):
    def test_published_instruction_closure(self):
        self.assertEqual(check(ROOT), [])

    def mutant(self, path, old=None, new=''):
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
            if old is None:
                file.unlink()
            else:
                text = file.read_text()
                self.assertIn(old, text)
                file.write_text(text.replace(old, new))
            self.assertTrue(check(target), 'mutant escaped: ' + path)


def negative(path, old=None, new=''):
    def test(self):
        self.mutant(path, old, new)
    return test


MUTANTS = {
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
