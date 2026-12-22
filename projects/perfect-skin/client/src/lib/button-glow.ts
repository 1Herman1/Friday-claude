import { mediaQuery } from './browser-capabilities'

// Native public controls include variants, icon actions and portalled dialogs.
// Links use explicit CTA conventions; text navigation and cards are not targets.
const PUBLIC_LINKS = 'main :is(a, button).group.inline-flex.min-h-11.text-primary, main :is(a, button):is(.rounded-full, .rounded-pill):is(.bg-primary, .bg-accent), main [role="alert"] > button'
const SELECTOR = `button, .ps-button, ${PUBLIC_LINKS}`

export function initButtonGlow(): () => void {
  const reduced = mediaQuery('(prefers-reduced-motion: reduce)')
  const fine = mediaQuery('(hover: hover) and (pointer: fine)')
  const timers = new Map<HTMLElement, number>()
  let active: HTMLElement | null = null
  let activePoint: { x: number; y: number } | null = null
  let frame = 0
  let generation = 0
  let disposed = false
  let pending: { el: HTMLElement; x: number; y: number } | null = null
  const eligible = (el: HTMLElement) => !disposed && !/^\/(?:admin|staff)(?:\/|$)/.test(window.location.pathname) && fine.matches && !reduced.matches && !document.hidden && el.isConnected && !el.closest('[inert], [hidden], [aria-busy="true"], [aria-hidden="true"]') && !el.matches(':disabled, [aria-disabled="true"], [aria-busy="true"]')
  const prepare = (el: HTMLElement) => {
    if (disposed || /^\/(?:admin|staff)(?:\/|$)/.test(window.location.pathname)) return
    const filled = el.matches('.bg-primary, .bg-accent, .bg-dark\\/70, .aria-pressed\\:bg-primary[aria-pressed="true"]')
    el.setAttribute('data-ps-glow-surface', filled || el.closest('footer, [data-card-theme="dark"]') ? 'light' : 'ink')
  }
  const focus = (event: Event) => {
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>(SELECTOR) : null
    if (el) prepare(el)
  }
  const reset = (el: HTMLElement) => {
    window.clearTimeout(timers.get(el))
    el.style.removeProperty('--ps-mx')
    el.style.removeProperty('--ps-my')
    timers.delete(el)
  }
  const clear = () => {
    generation++
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    pending = null
    activePoint = null
    if (!active) return
    const el = active
    active = null
    el.removeAttribute('data-ps-glow')
    window.clearTimeout(timers.get(el))
    // Preserve the last position during the fade, not an animation loop.
    timers.set(el, window.setTimeout(() => reset(el), 120))
  }
  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>(SELECTOR) : null
    if (!el || !eligible(el)) { clear(); return }
    if ((active && active !== el) || (pending && pending.el !== el)) clear()
    pending = { el, x: event.clientX, y: event.clientY }
    if (frame) return
    const version = generation
    frame = requestAnimationFrame(() => {
      if (disposed || version !== generation) return
      frame = 0
      const point = pending
      pending = null
      if (!point || !eligible(point.el)) return
      const rect = point.el.getBoundingClientRect()
      if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) return
      window.clearTimeout(timers.get(point.el))
      timers.delete(point.el)
      active = point.el
      activePoint = { x: point.x, y: point.y }
      prepare(active)
      active.style.setProperty('--ps-mx', `${Math.max(0, Math.min(rect.width, point.x - rect.left)).toFixed(2)}px`)
      active.style.setProperty('--ps-my', `${Math.max(0, Math.min(rect.height, point.y - rect.top)).toFixed(2)}px`)
      active.setAttribute('data-ps-glow', '')
    })
  }
  const out = (event: PointerEvent) => {
    const target = pending?.el ?? active
    if (target && (!(event.relatedTarget instanceof Node) || !target.contains(event.relatedTarget))) clear()
  }
  const observer = new MutationObserver(() => {
    if ((active && !eligible(active)) || (pending && !eligible(pending.el))) {
      const el = active
      clear()
      if (el) reset(el)
    } else if (active && activePoint) {
      const point = pending?.el === active ? pending : activePoint
      const rect = active.getBoundingClientRect()
      if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth || point.x < rect.left || point.x >= rect.right || point.y < rect.top || point.y >= rect.bottom) {
        const el = active
        clear()
        reset(el)
      } else {
        prepare(active)
        active.style.setProperty('--ps-mx', `${(point.x - rect.left).toFixed(2)}px`)
        active.style.setProperty('--ps-my', `${(point.y - rect.top).toFixed(2)}px`)
      }
    }
  })
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-disabled', 'aria-busy', 'inert', 'hidden', 'aria-hidden', 'aria-pressed'] })
  document.addEventListener('focusin', focus)
  document.addEventListener('pointerdown', focus, { passive: true })
  document.addEventListener('pointermove', move, { passive: true })
  document.addEventListener('pointerout', out, { passive: true })
  document.addEventListener('pointerleave', clear)
  document.addEventListener('pointercancel', clear)
  document.addEventListener('visibilitychange', clear)
  window.addEventListener('blur', clear)
  window.addEventListener('resize', clear, { passive: true })
  window.addEventListener('scroll', clear, { passive: true, capture: true })
  reduced.addEventListener('change', clear)
  fine.addEventListener('change', clear)
  return () => {
    disposed = true
    clear()
    observer.disconnect()
    document.removeEventListener('focusin', focus)
    document.removeEventListener('pointerdown', focus)
    document.querySelectorAll('[data-ps-glow-surface]').forEach(el => el.removeAttribute('data-ps-glow-surface'))
    document.removeEventListener('pointermove', move)
    document.removeEventListener('pointerout', out)
    document.removeEventListener('pointerleave', clear)
    document.removeEventListener('pointercancel', clear)
    document.removeEventListener('visibilitychange', clear)
    window.removeEventListener('blur', clear)
    window.removeEventListener('resize', clear)
    window.removeEventListener('scroll', clear, true)
    reduced.removeEventListener('change', clear)
    fine.removeEventListener('change', clear)
    for (const [el] of timers) reset(el)
  }
}
