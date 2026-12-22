import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useConsultation } from '@/context/ConsultationContext'

export function ConsultationPage() {
  const openConsultation = useConsultation()
  const location = useLocation()
  const openedEntry = useRef<string>()
  const reopenLink = useRef<HTMLAnchorElement>(null)
  const consultationUrl = `/consultation${location.search}`
  useEffect(() => {
    if (openedEntry.current === location.key) return
    openedEntry.current = location.key
    openConsultation(reopenLink.current ?? undefined, consultationUrl)
  }, [location.key, consultationUrl, openConsultation])
  return (
    <div className="container-app py-12">
      <h1 className="font-heading text-h2">Консультация косметолога</h1>
      <Link
        ref={reopenLink}
        to={consultationUrl}
        aria-haspopup="dialog"
        className="mt-5 inline-flex min-h-11 items-center text-primary underline"
        onClick={event => {
          event.preventDefault()
          openConsultation(event.currentTarget, consultationUrl)
        }}
      >
        Открыть консультацию
      </Link>
    </div>
  )
}
