import { createDraggable, type MotionDraggable } from '../../../../core/templates/motion';
import { lifecycleAction } from './policy';
const tile = document.querySelector<HTMLDivElement>('#tile')!;
const preview = document.querySelector<HTMLElement>('#preview')!;
const range = document.querySelector<HTMLInputElement>('#position')!;
const value = document.querySelector<HTMLOutputElement>('#value')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const left = document.querySelector<HTMLButtonElement>('#left')!;
const right = document.querySelector<HTMLButtonElement>('#right')!;
let commits = 0, cancels = 0, grabStart = 0, cancelling = false, destroyed = false;
let offscreen = false, observerEvents = 0, visibilityEvents = 0;
function sync(): void { if (destroyed) return; const x = Math.round(motion.draggable.x); range.value = String(x); value.value = String(x); }
function announce(): void { status.textContent = `Position ${Math.round(motion.draggable.x)} of 400.`; }
const handle = createDraggable(tile, { y: false, container: [0,400,0,0], containerFriction: 1,
  onGrab(self: MotionDraggable['draggable']) { grabStart=self.x; }, onUpdate: sync,
  // Commit means accepted physical release position, NOT planned inertia destination.
  onRelease() { if (cancelling || destroyed) return; commits++; sync(); announce(); },
  onSettle() { if (!cancelling && !destroyed) { sync(); announce(); } },
});
if (!handle) throw new Error('Reference requires a browser mount');
const motion = handle;
/** Pinned 4.5 public lifecycle: finish native listener teardown before disable.
 * disable alone misses touch preventers installed by handleMove. No engine patch,
 * no destroy-on-cancel, and no semantic release from the technical handleUp call.
 */
function cancel(restoreFocus = true): void {
  const d=motion.draggable; if (destroyed || !d.grabbed) return;
  cancelling=true;
  try { d.handleUp(); d.stop(); d.disable(); d.setX(grabStart,true); d.enable(); }
  finally { cancelling=false; }
  cancels++; sync(); status.textContent=`Drag cancelled. Position ${Math.round(d.x)} of 400.`;
  if (restoreFocus) range.focus({preventScroll:true});
}
function setPosition(x: number): void { if (destroyed) return; cancel(false); motion.draggable.stop(); motion.draggable.setX(Math.min(400, Math.max(0,x))); sync(); announce(); commits++; }
const onInput = (): void => setPosition(Number(range.value));
const onLeft = (): void => setPosition(motion.draggable.x-20);
const onRight = (): void => setPosition(motion.draggable.x+20);
const onKey = (e: KeyboardEvent): void => { if (e.key==='Escape' && motion.draggable.grabbed) { e.preventDefault(); cancel(); } };
const onCancel = (): void => cancel();
function suspend(): void {
  const action=lifecycleAction(destroyed,document.hidden,offscreen,motion.draggable.grabbed);
  if (action==='cancel') cancel(false); // Never scroll/focus an offscreen or hidden control.
  else if (action==='freeze') { motion.draggable.stop(); sync(); announce(); }
}
const onVisibility = (): void => { if (!destroyed) { visibilityEvents++; suspend(); } };
const observer = new IntersectionObserver(entries => { if (destroyed) return; for (const entry of entries) if (entry.target===preview) { observerEvents++; offscreen=!entry.isIntersecting; suspend(); } });
observer.observe(preview);
range.addEventListener('input', onInput);
left.addEventListener('click', onLeft); right.addEventListener('click', onRight);
document.addEventListener('keydown', onKey);
// DOM signal support is distinct from physical OS touch/pen certification.
document.addEventListener('pointercancel', onCancel, true);
document.addEventListener('touchcancel', onCancel, true);
document.addEventListener('visibilitychange', onVisibility);
const reference = {
  snapshot() { const d=motion.draggable; return {reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,hidden:document.hidden,velocity:d.velocity,x:d.x,value:Number(range.value),grabbed:d.grabbed,commits,cancels,focus:document.activeElement?.id,top:tile.getBoundingClientRect().top,offscreen,observerEvents,visibilityEvents,destroyed,inertiaPaused:Object.values(d.animate.animations).every(a => a.paused)}; },
  destroy(): void {
    if (destroyed) return; destroyed=true;
    observer.disconnect(); range.removeEventListener('input',onInput);
    left.removeEventListener('click',onLeft); right.removeEventListener('click',onRight);
    document.removeEventListener('keydown',onKey);
    document.removeEventListener('pointercancel',onCancel,true);
    document.removeEventListener('touchcancel',onCancel,true);
    document.removeEventListener('visibilitychange',onVisibility);
    motion.destroy();
  },
};
declare global { interface Window { reference: typeof reference } }
window.reference = reference;
