import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  } }, motionDiagnostics: { state: () => ({ ...current }), releases: [] } };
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
  await assert.rejects(acquireFinalInertia(async attempt => ({ ok: false, reason: 'zero', id: attempt }), attempts), /3 preparation gestures/);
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
for (const scenario of ['final-move-completion-180', 'genuine-zero-inertia']) test(`real headless ${scenario}`, () => {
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
  if (scenario === 'final-move-completion-180') {
    source = source.replace(pair, `let moveCompleted = false;
    await queueFinalRelease({
      move: (...args) => page.mouse.move(...args).then(async value => {
        await new Promise(resolve => setTimeout(resolve, 180));
        moveCompleted = true; return value;
      }),
      up: () => {
        (receipt.finalReleaseQueueChecks ??= []).push({ moveCompleted });
        assert.equal(moveCompleted, false, 'release must precede delayed move completion');
        return page.mouse.up();
      },
    }, box.x + 23 + 5 * 22, box.y + 31);`);
  } else {
    // Real held-pointer negative: native ticker consumes velocity, no engine patch.
    const start = source.indexOf("  await load('no-preference');\n  await sample('normal-before')");
    const end = source.indexOf('  const acquisition = await acquireFinalInertia');
    assert.ok(start > 0 && end > start);
    source = source.slice(0, start) + source.slice(end);
    source = source.replace(pair, 'await page.waitForTimeout(320); await page.mouse.up();');
  }
  const path = join(work, '.codex/scripts/test-motion-template.mjs');
  writeFileSync(path, source);
  const result = spawnSync(process.execPath, [path, '--integration'], { encoding: 'utf8', timeout: 90000 });
  writeFileSync(join(work, 'output.log'), result.stdout + result.stderr);
  console.log('Actual inertia regression evidence:', work);
  assert.equal(result.error, undefined);
  assert.equal(result.status, scenario === 'genuine-zero-inertia' ? 1 : 0, result.stdout + result.stderr);
  const receiptPath = result.stdout.match(/^Receipt: (.+)$/m)?.[1];
  assert.ok(receiptPath, 'real runner must retain failure/success receipt');
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
  const diagnostics = JSON.parse(readFileSync(resolve(receiptPath, '../diagnostics.json'), 'utf8'));
  writeFileSync(join(work, 'receipt.json'), JSON.stringify(receipt, null, 2));
  writeFileSync(join(work, 'diagnostics.json'), JSON.stringify(diagnostics, null, 2));
  if (scenario === 'genuine-zero-inertia') {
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
    for (const label of ['normal-mid', 'reduced-count', 'preference-restored-no-replay-after',
      'repeat-next', 'destroy-cleanup-after', 'destroy-inertia-cleanup-after']) {
      assert.ok(receipt.samples[label], `mandatory unchanged scenario: ${label}`);
    }
  }
});
