import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { ConsultationPopup } from '@/components/home/ConsultationPopup'
import { useDrawer } from './DrawerContext'
import { NEEDS_LABELS } from '@/lib/quiz-match'
import type { ConsultationPrefill } from '@/lib/consultation'

type OpenConsultation = (trigger?: HTMLElement, url?: string) => void
const ConsultationContext = createContext<OpenConsultation | null>(null)

export function ConsultationProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [prefill, setPrefill] = useState<ConsultationPrefill>({})
  const returnFocusTo = useRef<readonly (HTMLElement | null)[]>([])
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const { drawer, close } = useDrawer()
  const openConsultation = useCallback<OpenConsultation>((trigger, url = '/consultation') => {
    const params = new URL(url, window.location.origin).searchParams
    const concern = params.get('concern') ?? ''
    setPrefill({ concern: NEEDS_LABELS[concern] ?? (/^[a-z_]+$/.test(concern) ? '' : concern), source: params.get('source') ?? undefined })
    const transient = trigger?.closest('[role="dialog"], [data-consultation-transient]')
    returnFocusTo.current = transient
      ? [
          document.querySelector<HTMLElement>('header button[aria-label="Меню"], header [data-consultation-trigger]'),
          drawer === 'quiz' ? document.querySelector<HTMLElement>('[data-quiz-launcher]') : null,
        ]
      : [trigger ?? document.querySelector<HTMLElement>('header [data-consultation-trigger]')]
    close()
    clearTimeout(timer.current)
    if (drawer || transient) timer.current = setTimeout(() => setOpen(true), 350)
    else setOpen(true)
  }, [drawer, close])
  const onClose = useCallback(() => setOpen(false), [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return <ConsultationContext.Provider value={openConsultation}>{children}<ConsultationPopup open={open} onClose={onClose} returnFocusTo={returnFocusTo} prefill={prefill} /></ConsultationContext.Provider>
}

export function useConsultation() {
  const open = useContext(ConsultationContext)
  if (!open) throw new Error('ConsultationProvider is required')
  return open
}

export function ConsultationLink({ to = '/consultation', onClick, ...props }: Omit<LinkProps, 'to'> & { to?: string }) {
  const open = useConsultation()
  return <Link {...props} to={to} aria-haspopup="dialog" onClick={event => {
    event.preventDefault()
    open(event.currentTarget, to)
    onClick?.(event)
  }} />
}
