import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as shared from './lib/motion-inertia.mjs';
import { queueFinalRelease, acquireFinalInertia, installInertiaObservation, assertInertiaObservation } from './lib/motion-inertia.mjs';
import { runInNewContext } from 'node:vm';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

test('final release is queued before final move caller completion', async () => {
  let completeMove;
  let releaseStarted = false;
  const calls = [];
  const mouse = {
    move(x, y) { calls.push(['move', x, y]); return new Promise(resolve => { completeMove = resolve; }); },
    up() { calls.push(['up']); releaseStarted = true; return Promise.resolve(); },
  };
  const operation = queueFinalRelease(mouse, 173, 211);
  try {
    assert.equal(releaseStarted, true, 'release must not await aged final move ACK');
    assert.deepEqual(calls, [['move', 173, 211], ['up']]);
  } finally { completeMove(); await operation; }
});

test('queued transport failure propagates without suppressing release', async () => {
  let ups = 0;
  await assert.rejects(queueFinalRelease({ move() { return Promise.reject(new Error('transport')); },
    up() { ups++; return Promise.resolve(); } }, 0, 0), /transport/);
  assert.equal(ups, 1);
});

function observerHarness() {
  const callbacks = [];
  const listeners = {};
  let time = 0;
  let current = { x: 150, releases: 0, inertiaPaused: true };
  let destroys = 0;
  let atDestroy;
  const window = { pilot: { snapshot: () => ({ ...current }), destroy() {
    atDestroy = { ...current }; destroys++; return { ...current, inertiaPaused: true };
  } }, motionDiagnostics: { pageId: 'unit-document', media: { matches: false, addEventListener() {}, removeEventListener() {} }, state: () => ({ ...current }), releases: [] } };
  runInNewContext(`(${installInertiaObservation.toString()})()`, { window,
    document: { addEventListener(type, callback) { listeners[type] = callback; } },
    performance: { now: () => time }, requestAnimationFrame: callback => callbacks.push(callback) });
  return { window, get destroys() { return destroys; }, get atDestroy() { return atDestroy; },
    frame(value, elapsed = 16) { current = { ...current, ...value }; time += elapsed; callbacks.shift()(); },
    release(live = true) {
      listeners.mouseup({ isTrusted: true, timeStamp: time, clientX: 173, clientY: 211 });
      current = { ...current, releases: 1, inertiaPaused: !live };
      window.motionDiagnostics.releases.push({ ...current });
    } };
}

test('real observer protocol destroys only inside a live progress callback', () => {
  const h = observerHarness(); h.window.motionInertia.arm(); h.release();
  h.frame({ x: 150.5 }); assert.equal(h.destroys, 0);
  h.frame({ x: 152 }); assert.equal(h.destroys, 1);
  assert.equal(h.atDestroy.inertiaPaused, false);
  assertInertiaObservation(h.window.motionInertia.read());
});

test('zero inertia and natural settlement cannot authorize destroy', () => {
  for (const releaseLive of [false, true]) {
    const h = observerHarness(); h.window.motionInertia.arm(); h.release(releaseLive);
    h.frame({ x: 152, inertiaPaused: true });
    assert.equal(h.destroys, 0);
    assert.throws(() => assertInertiaObservation(h.window.motionInertia.read()), /prerequisite/);
  }
});

test('bounded acquisition retains all three failed preparation gestures', async () => {
  const attempts = [];
  await assert.rejects(acquireFinalInertia(async attempt => ({ ok: false, reason: 'release-not-live', id: attempt, release: { inertiaPaused: true }, events: [{ type: 'mouseup', trusted: true }] }), attempts), /3 preparation gestures/);
  assert.deepEqual(attempts.map(a => a.attempt), [1, 2, 3]);
});

test('a dependent assertion failure is never retried as preparation', async () => {
  const attempts = []; let calls = 0;
  await assert.rejects(acquireFinalInertia(async () => { calls++; return { ok: true, release: { inertiaPaused: true } }; }, attempts), /actual release/);
  assert.equal(calls, 1); assert.equal(attempts.length, 1);
});

test('no release is bounded by time and does not call public destroy', () => {
  const h = observerHarness(); h.window.motionInertia.arm(); h.frame({}, 801);
  assert.equal(h.window.motionInertia.read().reason, 'no-live-progress-within-bound');
  assert.equal(h.destroys, 0);
});

const root = resolve(import.meta.dirname, '../..');
for (const scenario of ['final-move-completion-180', 'restored-move-completion-180', 'genuine-zero-inertia', 'restored-page-reset']) test(`real headless ${scenario}`, () => {
  assert.ok(process.env.MOTION_DEPS && process.env.MOTION_BROWSER, 'existing isolated deps/browser required');
  const work = mkdtempSync(join(os.homedir(), '.hermes/cache/scratch/motion-inertia-regression-'));
  const closure = ['.codex/scripts/lib/motion-inertia.mjs', '.codex/scripts/lib/motion-observation.mjs',
    'docs/core/templates/motion.ts', ...['fixture.ts', 'fixture.html'].map(name =>
      'docs/research/design-agent-upgrade/rollout/motion-pilot/' + name)];
  for (const path of closure) {
    mkdirSync(resolve(work, path, '..'), { recursive: true });
    writeFileSync(join(work, path), readFileSync(join(root, path)));
  }
  let source = readFileSync(join(root, '.codex/scripts/test-motion-template.mjs'), 'utf8');
  const pair = 'await queueFinalRelease(page.mouse, box.x + 23 + 5 * 22, box.y + 31);';
  assert.ok(source.includes(pair));
  if (scenario === 'final-move-completion-180' || scenario === 'restored-move-completion-180') {
    source = source.replace(pair, `let moveCompleted = false;
    await queueFinalRelease({
      move: (...args) => page.mouse.move(...args).then(async value => {
        if (phase === '${scenario === 'restored-move-completion-180' ? 'restored' : 'final-destroy'}')
          await new Promise(resolve => setTimeout(resolve, 180));
        moveCompleted = true; return value;
      }),
      up: () => {
        (receipt.finalReleaseQueueChecks ??= []).push({ moveCompleted });
        assert.equal(moveCompleted, false, 'release must precede delayed move completion');
        return page.mouse.up();
      },
    }, box.x + 23 + 5 * 22, box.y + 31);`);
  } else if (scenario === 'genuine-zero-inertia') {
    // Real held-pointer negative: native ticker consumes velocity, no engine patch.
    const start = source.indexOf("  await load('no-preference');\n  await sample('normal-before')");
    const end = source.indexOf("  await load('no-preference');\n  const acquisition = await releaseLive('final-destroy'");
    assert.ok(start > 0 && end > start);
    source = source.slice(0, start) + source.slice(end);
    source = source.replace(pair, 'await page.waitForTimeout(320); await page.mouse.up();');
  } else {
    const restored = "  const restoredAcquisition = await releaseLive('restored', 'observe', restoredPhase);";
    assert.ok(source.includes(restored));
    source = source.replace(restored, "  await load('no-preference');\n" + restored);
  }
  const path = join(work, '.codex/scripts/test-motion-template.mjs');
  writeFileSync(path, source);
  const result = spawnSync(process.execPath, [path, '--integration'], { encoding: 'utf8', timeout: 90000,
    env: Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      !key.startsWith('GIT_') && !['PYTHONPATH', 'NODE_PATH', 'NODEPATH'].includes(key))) });
  writeFileSync(join(work, 'output.log'), result.stdout + result.stderr);
  console.log('Actual inertia regression evidence:', work);
  assert.equal(result.error, undefined);
  assert.equal(result.status, ['genuine-zero-inertia', 'restored-page-reset'].includes(scenario) ? 1 : 0, result.stdout + result.stderr);
  const receiptPath = result.stdout.match(/^Receipt: (.+)$/m)?.[1];
  assert.ok(receiptPath, 'real runner must retain failure/success receipt');
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
  const diagnostics = JSON.parse(readFileSync(resolve(receiptPath, '../diagnostics.json'), 'utf8'));
  writeFileSync(join(work, 'receipt.json'), JSON.stringify(receipt, null, 2));
  writeFileSync(join(work, 'diagnostics.json'), JSON.stringify(diagnostics, null, 2));
  if (scenario === 'restored-page-reset') {
    assert.match(result.stderr, /phase history changed: pageId/);
    assert.equal(receipt.result, 'FAIL');
    assert.ok(receipt.inertiaPhases.dynamic.at(-1).ok);
    assert.equal(receipt.inertiaPhases.restored.length, 0, 'reset must fail before any preparation');
  } else if (scenario === 'genuine-zero-inertia') {
    assert.match(result.stderr, /failed after 3 preparation gestures/);
    assert.equal(diagnostics.preparationAttempts.length, 3);
    for (const attempt of diagnostics.preparationAttempts) {
      assert.equal(attempt.ok, false); assert.equal(attempt.reason, 'release-not-live');
      assert.equal(attempt.release.velocity, 0); assert.equal(attempt.release.inertiaPaused, true);
      assert.ok(attempt.events.some(e => e.type === 'mouseup' && e.trusted));
      assert.equal(attempt.disposed, undefined);
      assert.throws(() => assertInertiaObservation(attempt), /prerequisite/);
    }
    assert.equal(receipt.result, 'FAIL');
  } else {
    assert.equal(receipt.result, 'PASS');
    assert.ok(receipt.finalReleaseQueueChecks.every(value => !value.moveCompleted));
    assert.ok(receipt.finalInertia.length >= 1 && receipt.finalInertia.length <= 3);
    assertInertiaObservation(receipt.finalInertia.at(-1));
    for (const phase of ['normal', 'dynamic', 'restored']) {
      assertInertiaObservation(receipt.inertiaPhases[phase].at(-1), 'observe');
    }
    const dynamic = receipt.inertiaPhases.dynamic.at(-1);
    const restored = receipt.inertiaPhases.restored.at(-1);
    shared.assertInertiaPhase(restored.context, { ...dynamic.context, preferences: [false, true, false] });
    assert.deepEqual(restored.context.mediaEvents.map(e => e.reduced), [true, false]);
    assert.ok(restored.context.mediaEvents.every(e => e.trusted), 'real browser media transitions required');
    assert.ok(restored.release.releases > dynamic.release.releases, 'same wrapper release counter continues');
    for (const label of ['normal-mid', 'reduced-count', 'preference-restored-no-replay-after',
      'repeat-next', 'destroy-cleanup-after', 'destroy-inertia-cleanup-after']) {
      assert.ok(receipt.samples[label], `mandatory unchanged scenario: ${label}`);
    }
  }
});

test('shared observe acquisition returns genuine release and live progress without destroying', () => {
  const h = observerHarness(); h.window.motionInertia.arm({ mode: 'observe' }); h.release();
  h.frame({ x: 152 });
  assert.equal(h.destroys, 0, 'observe must not destroy');
  assert.equal(h.window.motionInertia.read().release.x, 150);
  assert.equal(h.window.motionInertia.read().moving.x, 152);
});

test('shared acquisition rejects unexpected protocol failures without retry', async () => {
  let calls = 0;
  await assert.rejects(acquireFinalInertia(async () => {
    calls++; return { ok: false, reason: 'wrong-event-id' };
  }, []), /unrecognized prerequisite failure/);
  assert.equal(calls, 1);
});

test('shared phase history rejects a fresh page or recreated wrapper after preference restore', () => {
  assert.equal(typeof shared.assertInertiaPhase, 'function', 'shared phase contract missing');
  const expected = { pageId: 'original-document', preferences: [false, true, false], adds: 1, removes: 0 };
  assert.doesNotThrow(() => shared.assertInertiaPhase(expected, expected));
  for (const changed of [
    { pageId: 'fresh-document' }, { preferences: [false] }, { adds: 2 }, { removes: 1 },
  ]) assert.throws(() => shared.assertInertiaPhase({ ...expected, ...changed }, expected), /phase history/);
});

test('shared missing native release is a protocol error, not retryable preparation', async () => {
  let calls = 0;
  await assert.rejects(shared.acquireInertia(async () => {
    calls++; return { ok: false, reason: 'no-live-progress-within-bound', release: null, events: [] };
  }, []), /native release evidence/);
  assert.equal(calls, 1);
});

test('shared observer cannot authorize progress beyond the fixed 800ms bound', () => {
  const h = observerHarness(); h.window.motionInertia.arm({ mode: 'observe' }); h.release();
  h.frame({ x: 152 }, 801);
  assert.equal(h.window.motionInertia.read().ok, false);
});

test('shared preparation input errors propagate once without retry', async () => {
  for (const message of ['grab must hit tile', 'wrong event id', 'synthetic input', 'transport']) {
    let calls = 0;
    await assert.rejects(shared.acquireInertia(async () => { calls++; throw new Error(message); }, []),
      error => error.message === message);
    assert.equal(calls, 1);
  }
});
