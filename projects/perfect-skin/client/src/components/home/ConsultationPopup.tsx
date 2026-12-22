import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useDialog } from '@/hooks/useDialog'
import { BTN_PRIMARY, LINK_MORE } from '@/components/about/classes'
import { IconClose, IconPhone } from '@/components/icons'
import { ConsultationForm } from './ConsultationForm'
import { CONSULTATION_TELEGRAM, type ConsultationPrefill } from '@/lib/consultation'
import './consultation.css'

type Props = { open: boolean; onClose: () => void; returnFocusTo: RefObject<readonly (HTMLElement | null)[]>; prefill?: ConsultationPrefill }

export function ConsultationPopup({ open, onClose, returnFocusTo, prefill }: Props) {
  const [expanded, setExpanded] = useState(false)
  const titleId = useId()
  const descriptionId = useId()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const formTitleRef = useRef<HTMLHeadingElement>(null)
  const { mounted, shown, dialogRef } = useDialog(open, onClose, titleRef, returnFocusTo)
  useEffect(() => { if (!mounted) setExpanded(false) }, [mounted])
  useEffect(() => { if (expanded) formTitleRef.current?.focus({ preventScroll: true }) }, [expanded])
  if (!mounted) return null
  return createPortal(
    <div className="fixed inset-0 z-[60] grid items-end justify-items-center p-0 md:items-center md:p-6">
      <div onClick={onClose} aria-hidden="true" className={`absolute inset-0 bg-foreground/40 transition-opacity duration-200 motion-reduce:transition-none ${shown ? 'opacity-100' : 'opacity-0'}`} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
        className={`consultation-dialog relative flex max-h-[90dvh] w-full flex-col overflow-clip rounded-t-block bg-card p-5 shadow-lg md:rounded-block md:p-8 ${expanded ? 'md:max-w-2xl' : 'md:max-w-md'} ${shown ? 'opacity-100 translate-y-0' : 'pointer-events-none opacity-0 translate-y-2'}`}>
        <div className="flex shrink-0 items-start gap-4 bg-card">
          <h2 ref={titleRef} tabIndex={-1} id={titleId} className="pt-1 font-heading text-h3 font-bold outline-none">Консультация косметолога</h2>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="-mr-2 -mt-1 ml-auto grid size-11 shrink-0 place-items-center rounded-pill text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><IconClose size={20} /></button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-1 -mx-1">
        <p id={descriptionId} className="mt-3 text-body leading-body text-muted-foreground">Позвоните и опишите задачу специалисту, и он подскажет уход и подберёт средства</p>
        <a href="tel:+74951832848" className={`${BTN_PRIMARY} mt-5 gap-3 sm:w-full`}><IconPhone size={20} /><span className="tabular-nums">+7 (495) 183-28-48</span></a>
        <p className="mt-3 text-center text-body-sm text-muted-foreground">Пн–Пт 10:00–21:00, Сб 11:00–17:00</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 text-body-sm">
          <a href={CONSULTATION_TELEGRAM} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">Telegram ↗</a>
          <span className="text-muted-foreground">MAX пока недоступен</span>
        </div>
        <button type="button" onClick={() => setExpanded(true)} aria-expanded={expanded} aria-controls={`${titleId}-form`} className={`${LINK_MORE} mt-2 w-full justify-center`}>Оставить заявку — перезвоним сами</button>
        <div id={`${titleId}-form`} className={`consultation-expansion ${expanded ? 'is-expanded' : ''}`} aria-hidden={!expanded}>
          <div className="min-h-0 overflow-hidden">
            {expanded && <section className="mt-5 border-t border-border pt-5">
              <h3 ref={formTitleRef} tabIndex={-1} className="font-heading text-h3 font-bold outline-none">Записаться на консультацию</h3>
              <p className="mt-2 text-body-sm text-muted-foreground">Опишите вашу задачу или вопрос. Косметолог позвонит или напишет в удобном мессенджере</p>
              <ConsultationForm prefill={prefill} />
            </section>}
          </div>
        </div>
        </div>
      </div>
    </div>, document.body,
  )
}
