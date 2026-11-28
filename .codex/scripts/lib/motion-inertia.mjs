import assert from 'node:assert/strict';

export async function queueFinalRelease(mouse, x, y) {
  // Caller ordering only: trusted native delivery remains an observed prerequisite.
  await Promise.all([mouse.move(x, y), mouse.up()]);
}

export function assertInertiaPhase(actual, expected) {
  assert.ok(actual && expected, 'phase history is required');
  for (const key of ['pageId', 'preferences', 'adds', 'removes']) {
    assert.deepEqual(actual[key], expected[key], `phase history changed: ${key}`);
  }
}

export function assertInertiaObservation(value, mode = 'destroy') {
  assert.equal(value?.ok, true, 'native live-inertia prerequisite was not acquired');
  assert.equal(value.release.inertiaPaused, false, 'actual release must start live');
  assert.equal(value.moving.inertiaPaused, false, 'must still be live at progress observation');
  assert.ok(Math.abs(value.moving.x - value.release.x) > 1, 'live rAF progress must exceed 1px');
  assert.ok(value.events.some(e => e.type === 'mouseup' && e.trusted), 'trusted native release required');
  if (mode === 'destroy') {
    assert.equal(value.destroyedInFrame, true, 'public destroy must share the progress callback');
  } else {
    assert.equal(mode, 'observe');
    assert.equal(value.destroyedInFrame, undefined, 'observe must not destroy');
    assert.equal(value.disposed, undefined, 'observe must not dispose');
  }
}

export async function acquireInertia(prepare, attempts, { mode = 'observe', phase } = {}) {
  assert.ok(mode === 'observe' || mode === 'destroy', 'invalid acquisition mode');
  // Only recognized non-live preparation can be retried. No dependent work here.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const value = await prepare(attempt);
    attempts.push({ attempt, ...value });
    if (phase) assertInertiaPhase(value.context, phase);
    if (value.ok) { assertInertiaObservation(value, mode); return value; }
    assert.ok(['release-not-live', 'no-live-progress-within-bound'].includes(value.reason),
      'unrecognized prerequisite failure');
    assert.ok(value.release && value.events?.some(e => e.type === 'mouseup' && e.trusted),
      'native release evidence is required for retryable preparation');
  }
  assert.fail('native live-inertia prerequisite failed after 3 preparation gestures');
}

export const acquireFinalInertia = (prepare, attempts) => acquireInertia(prepare, attempts, { mode: 'destroy' });

// Serialized into the page; actual public onRelease snapshots are the anchor.
export function installInertiaObservation() {
  if (window.motionInertia) throw new Error('inertia observer already installed');
  let active;
  let sequence = 0;
  const events = [];
  const media = window.motionDiagnostics.media;
  const pageId = window.motionDiagnostics.pageId;
  const preferences = [media.matches];
  const mediaEvents = [];
  const onPreference = event => {
    preferences.push(event.matches);
    mediaEvents.push({ reduced: event.matches, trusted: event.isTrusted, time: performance.now() });
  };
  // Raw diagnostic MQL, not the fixture's counted production subscription.
  media.addEventListener('change', onPreference);
  const context = () => {
    const { adds, removes } = window.pilot.snapshot();
    return { pageId, preferences: [...preferences], mediaEvents: [...mediaEvents], adds, removes };
  };
  for (const type of ['mousedown', 'mousemove', 'mouseup']) {
    document.addEventListener(type, event => {
      const state = window.motionDiagnostics.state();
      const entry = { type, trusted: event.isTrusted, eventTime: event.timeStamp,
        time: performance.now(), clientX: event.clientX, clientY: event.clientY,
        targetTile: event.target?.id === 'tile', ...state };
      events.push(entry);
      if (events.length > 128) events.shift();
      if (active && !active.done) active.events.push(entry);
    }, true);
  }
  window.motionInertia = {
    events, context,
    arm({ mode = 'destroy' } = {}) {
      if (!['observe', 'destroy'].includes(mode)) throw new Error('invalid acquisition mode');
      if (active && !active.done) throw new Error('inertia observer already armed');
      const initial = window.pilot.snapshot();
      const value = { id: ++sequence, mode, ok: false, done: false, frames: [], events: [],
        context: context(), initial, started: performance.now(), release: null };
      active = value;
      const fail = reason => { value.context = context(); value.reason = reason; value.done = true; };
      const tick = () => {
        const current = window.motionDiagnostics.state();
        value.frames.push(current);
        if (current.releases > initial.releases) value.release ??= window.motionDiagnostics.releases[initial.releases];
        if (performance.now() - value.started >= 800 || value.frames.length >= 120) {
          fail('no-live-progress-within-bound'); return;
        }
        if (current.releases > initial.releases) {
          // Read the exact consumer onRelease entry, never a late sampled start.
          value.release ??= window.motionDiagnostics.releases[initial.releases];
          if (current.releases !== initial.releases + 1 || !value.release ||
              !value.events.some(e => e.type === 'mouseup' && e.trusted)) {
            fail('invalid-native-release'); return;
          }
          if (value.release.inertiaPaused !== false || current.inertiaPaused !== false) {
            fail('release-not-live'); return;
          }
          if (Math.abs(current.x - value.release.x) > 1) {
            value.context = context();
            value.moving = current;
            if (mode === 'destroy') {
              // Live test and actual public destroy share this synchronous task.
              value.disposed = window.pilot.destroy();
              value.destroyedInFrame = true;
              media.removeEventListener('change', onPreference);
            }
            value.ok = true; value.done = true; return;
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return value.id;
    },
    read() { return active; },
  };
}
