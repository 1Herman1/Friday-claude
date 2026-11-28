import assert from 'node:assert/strict';

export async function queueFinalRelease(mouse, x, y) {
  // Caller ordering only: trusted native delivery remains an observed prerequisite.
  await Promise.all([mouse.move(x, y), mouse.up()]);
}

export function assertInertiaObservation(value) {
  assert.equal(value?.ok, true, 'native live-inertia prerequisite was not acquired');
  assert.equal(value.release.inertiaPaused, false, 'actual release must start live');
  assert.equal(value.moving.inertiaPaused, false, 'must still be live at public destroy');
  assert.ok(Math.abs(value.moving.x - value.release.x) > 1, 'live rAF progress must exceed 1px');
  assert.ok(value.events.some(e => e.type === 'mouseup' && e.trusted), 'trusted native release required');
  assert.equal(value.destroyedInFrame, true, 'public destroy must share the progress callback');
}

export async function acquireFinalInertia(prepare, attempts) {
  // Retries belong only to prerequisite preparation, never dependent assertions.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const value = await prepare(attempt);
    attempts.push({ attempt, ...value });
    if (value.ok) { assertInertiaObservation(value); return value; }
  }
  assert.fail('native live-inertia prerequisite failed after 3 preparation gestures');
}

// Serialized into the page; no engine mutation, synthetic events or protocol sleeps.
export function installInertiaObservation() {
  let active;
  let sequence = 0;
  const events = [];
  for (const type of ['mousedown', 'mousemove', 'mouseup']) {
    document.addEventListener(type, event => {
      const state = window.motionDiagnostics.state();
      const entry = { type, trusted: event.isTrusted, eventTime: event.timeStamp,
        time: performance.now(), clientX: event.clientX, clientY: event.clientY,
        targetTile: event.target?.id === 'tile', ...state };
      events.push(entry);
      if (events.length > 128) events.shift();
      if (active) active.events.push(entry);
    }, true);
  }
  window.motionInertia = {
    events,
    arm() {
      if (active && !active.done) throw new Error('inertia observer already armed');
      const initial = window.pilot.snapshot();
      const value = { id: ++sequence, ok: false, done: false, frames: [], events: [],
        initial, started: performance.now(), release: null };
      active = value;
      const tick = () => {
        const current = window.motionDiagnostics.state();
        value.frames.push(current);
        if (current.releases > initial.releases) {
          value.release ??= window.motionDiagnostics.releases.at(-1);
          if (!value.release || value.release.inertiaPaused || current.inertiaPaused) {
            value.reason = 'release-not-live'; value.done = true; return;
          }
          if (value.events.some(e => e.type === 'mouseup' && e.trusted) &&
              Math.abs(current.x - value.release.x) > 1) {
            // The strict live check and actual public destroy have no intervening await.
            if (current.inertiaPaused !== false) throw new Error('not live at destroy');
            value.moving = current;
            value.disposed = window.pilot.destroy();
            value.destroyedInFrame = true;
            value.ok = true; value.done = true; return;
          }
        }
        if (performance.now() - value.started >= 800 || value.frames.length >= 120) {
          value.reason = 'no-live-progress-within-bound'; value.done = true; return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return value.id;
    },
    read() { return active; },
  };
}
