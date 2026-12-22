import { useEffect, useRef, useState, type RefObject } from 'react'
import { lockBodyScroll, unlockBodyScroll } from '@/lib/scroll-lock'

const EXIT_MS = 200
const FOCUSABLE = 'a[href], button, input, select, textarea, iframe, summary, [contenteditable], [tabindex]'
const openDialogs: HTMLDivElement[] = []

function isVisible(element: HTMLElement) {
  return element.isConnected &&
    !element.closest('[inert], [aria-hidden="true"]') &&
    !element.matches(':disabled') &&
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === 'visible'
}

function canRestoreFocus(element: HTMLElement | null): element is HTMLElement {
  if (!element || !isVisible(element)) return false
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).opacity === '0') return false
  }
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 &&
    rect.bottom > 0 && rect.top < window.innerHeight &&
    rect.right > 0 && rect.left < window.innerWidth
}

export function useDialog(
  open: boolean,
  onClose: () => void,
  initialFocusRef: RefObject<HTMLElement>,
  returnFocusTo?: RefObject<readonly (HTMLElement | null)[]>,
) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<readonly (HTMLElement | null)[]>([])

  useEffect(() => {
    if (open) {
      // Safari не фокусирует кнопку по клику — поэтому явная цель возврата важнее activeElement
      const active = document.activeElement
      const candidates = returnFocusTo?.current ?? []
      returnFocusRef.current = candidates.some(Boolean)
        ? candidates
        : [active instanceof HTMLElement ? active : null]
      setMounted(true)
      return
    }

    setShown(false)
    const timer = setTimeout(() => {
      const candidates = returnFocusRef.current
      const wasTopmost = openDialogs[openDialogs.length - 1] === dialogRef.current
      const underlying = openDialogs[openDialogs.length - 2]
      returnFocusRef.current = []
      setMounted(false)
      if (!wasTopmost) return
      const opener = candidates.find(candidate =>
        canRestoreFocus(candidate) && (!underlying || underlying.contains(candidate)),
      )
      opener?.focus({ preventScroll: true })
    }, EXIT_MS)
    return () => clearTimeout(timer)
  }, [open, returnFocusTo])

  useEffect(() => {
    if (!open || !mounted) return
    // Start after the mounted commit, retaining a hidden frame before entry.
    let active = true
    let enterRaf: number | undefined
    const mountRaf = requestAnimationFrame(() => {
      if (!active) return
      enterRaf = requestAnimationFrame(() => {
        if (active) setShown(true)
      })
    })
    return () => {
      active = false
      cancelAnimationFrame(mountRaf)
      if (enterRaf !== undefined) cancelAnimationFrame(enterRaf)
    }
  }, [open, mounted])

  useEffect(() => {
    if (!mounted) return
    lockBodyScroll()
    return unlockBodyScroll
  }, [mounted])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!mounted || !dialog) return
    openDialogs.push(dialog)
    return () => {
      openDialogs.splice(openDialogs.indexOf(dialog), 1)
    }
  }, [mounted])

  useEffect(() => {
    if (open && mounted) initialFocusRef.current?.focus({ preventScroll: true })
  }, [open, mounted, initialFocusRef])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!mounted || !dialog) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialog !== openDialogs[openDialogs.length - 1]) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        if (open) onClose()
        return
      }
      if (event.key !== 'Tab') return
      event.preventDefault()

      const tabbable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
        .filter(element => element.tabIndex >= 0 && isVisible(element))
      const order = (element: HTMLElement) => element.tabIndex || Infinity
      tabbable.sort((a, b) => order(a) - order(b))

      const active = document.activeElement as HTMLElement
      const index = tabbable.indexOf(active)
      const backward = event.shiftKey
      const step = backward ? -1 : 1
      let next: HTMLElement | undefined
      if (index >= 0) {
        next = tabbable[index + step]
      } else if (dialog.contains(active)) {
        const direction = backward ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING
        const candidates = backward ? [...tabbable].reverse() : tabbable
        next = candidates.find(element => active.compareDocumentPosition(element) & direction)
      }
      const target = next ?? tabbable[backward ? tabbable.length - 1 : 0] ?? initialFocusRef.current
      target?.focus()
    }

    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [open, mounted, onClose, initialFocusRef])

  return { mounted, shown, dialogRef }
}
