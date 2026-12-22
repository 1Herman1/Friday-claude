import { useRef, useState, type FormEvent } from 'react'
import { useAuth } from '@/context/AuthContext'
import { ApiError, fetchApi } from '@/lib/api'
import { consultationFormSchema, type ConsultationPrefill } from '@/lib/consultation'
import { BTN_PRIMARY } from '@/components/about/classes'

const isSnapshot = import.meta.env.VITE_API_MODE === 'snapshot'
const inputClass = 'mt-1 w-full min-h-11 rounded-block border border-border-strong bg-card px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function ConsultationForm({ prefill = {} }: { prefill?: ConsultationPrefill }) {
  const { user } = useAuth()
  const [values, setValues] = useState({ name: user?.name ?? '', phone: user?.phone ?? '', email: user?.email ?? '', concern: prefill.concern ?? '', message: '', consentPd: false, consentHealth: false })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [success, setSuccess] = useState(false)
  const pendingRef = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pendingRef.current) return
    setError('')
    const parsed = consultationFormSchema.safeParse({ ...values, email: values.email.trim() })
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message
      setErrors(next)
      const first = formRef.current?.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`)
      first?.focus()
      return
    }
    setErrors({})
    if (isSnapshot) {
      setError('В режиме просмотра отправка недоступна. Позвоните по указанному номеру.')
      return
    }
    pendingRef.current = true
    setPending(true)
    try {
      const data = parsed.data
      const result = await fetchApi<{ ok: boolean }>('/api/v1/consultations', {
        method: 'POST',
        body: JSON.stringify({ name: data.name, phone: data.phone, email: data.email || undefined, concern: data.concern || undefined, message: data.message || undefined, channel: 'phone', source: ['tile', 'quiz', 'contacts'].includes(prefill.source ?? '') ? prefill.source : undefined, consentPd: 'true', consentHealth: 'true' }),
      })
      if (result.ok !== true) throw new Error('Unconfirmed response')
      setSuccess(true)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.code === 'RATE_LIMITED' ? 'Слишком много запросов. Попробуйте позже.' : failure.message : 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  if (success) return <div role="status" className="mt-4 rounded-block bg-success/10 p-5"><p className="font-semibold">Заявка принята</p><p className="mt-2">Специалист свяжется с вами в рабочее время.</p></div>

  return <form ref={formRef} noValidate onSubmit={submit} aria-busy={pending} className="mt-5 space-y-4">
    {isSnapshot && <p className="text-body-sm text-muted-foreground">В режиме просмотра заявка не отправляется. Для проверки используйте вымышленные данные.</p>}
    <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
      {([
        ['name', 'Имя', 'text', 80, 'name'],
        ['phone', 'Телефон', 'tel', 40, 'tel'],
        ['email', 'Email (необязательно)', 'email', 120, 'email'],
        ['concern', 'Главная задача', 'text', 80, 'off'],
      ] as const).map(([name, label, type, maxLength, autoComplete]) => <div key={name}>
        <label htmlFor={`consult-${name}`} className="text-body-sm font-semibold">{label}</label>
        <input id={`consult-${name}`} name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} required={name === 'phone'} value={values[name]} onChange={event => setValues(previous => ({ ...previous, [name]: event.target.value }))} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `consult-${name}-error` : undefined} className={inputClass} />
        {errors[name] && <p id={`consult-${name}-error`} className="mt-1 text-body-sm text-destructive">{errors[name]}</p>}
      </div>)}
      <div className="sm:col-span-2">
        <label htmlFor="consult-message" className="text-body-sm font-semibold">Подробности</label>
        <textarea id="consult-message" name="message" rows={3} maxLength={1000} value={values.message} onChange={event => setValues(previous => ({ ...previous, message: event.target.value }))} className={inputClass} />
      </div>
      {(['consentPd', 'consentHealth'] as const).map(name => <div key={name} className="sm:col-span-2">
        <label className="flex gap-3 text-body-sm leading-relaxed">
          <input id={`consult-${name}`} name={name} type="checkbox" required checked={values[name]} onChange={event => setValues(previous => ({ ...previous, [name]: event.target.checked }))} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `consult-${name}-error` : undefined} className="mt-1 size-5 shrink-0 accent-primary" />
          <span>{name === 'consentPd' ? <>Я согласен на обработку персональных данных. Подробнее в <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">политике конфиденциальности (откроется в новой вкладке)</a>.</> : 'Понимаю, что сообщение может содержать сведения о состоянии кожи, и согласен на их обработку для консультации.'}</span>
        </label>
        {errors[name] && <p id={`consult-${name}-error`} className="mt-1 text-body-sm text-destructive">{errors[name]}</p>}
      </div>)}
    </fieldset>
    {error && <p role="alert" className="rounded-block bg-destructive/10 p-3 text-body-sm text-destructive">{error}</p>}
    <button type="submit" disabled={pending} className={`${BTN_PRIMARY} w-full sm:w-full`}>{isSnapshot ? 'Проверить заявку' : pending ? 'Отправляем…' : 'Отправить заявку'}</button>
    <p role="status" className="sr-only">{pending ? 'Отправка заявки. Пожалуйста, подождите.' : ''}</p>
  </form>
}
