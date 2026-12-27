import { useEffect, useState } from 'react'
import { requestTestPayment, type PaymentAvailability, type PaymentView } from '../../lib/payment-api'

export function PaymentPanel({ number, availability, returnFromProvider = false }: {
  number: string; availability?: PaymentAvailability; returnFromProvider?: boolean
}) {
  const [view, setView] = useState<PaymentView | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const check = async () => {
    setBusy(true); setError(null); setView(null)
    try { setView(await requestTestPayment(number)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось проверить тестовую оплату') }
    finally { setBusy(false) }
  }
  useEffect(() => {
    if (!returnFromProvider) return
    let active = true
    setBusy(true); setView(null); setError(null)
    requestTestPayment(number).then(result => { if (active) setView(result) })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Не удалось проверить тестовую оплату') })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [number, returnFromProvider])

  if (availability === 'disabled') return <p className="my-4 text-sm text-muted-foreground">Тестовая оплата пока недоступна</p>
  return <section className="my-6 space-y-3" aria-label="Тестовая оплата" aria-busy={busy}>
    <h2 className="font-semibold">Тестовая оплата ЮKassa</h2>
    <p className="text-sm text-muted-foreground">Только тестовый режим, без реальных денег.</p>
    {view?.status === 'succeeded' && <p role="status">Тестовая оплата подтверждена провайдером.</p>}
    {view?.status === 'canceled' && <p role="status">Тестовая оплата отменена. Для новой попытки обратитесь в поддержку.</p>}
    {view?.status === 'waiting_for_capture' && <p role="status">Тестовая оплата ожидает подтверждения провайдера.</p>}
    {view?.status === 'pending' && <p role="status">Ожидаем завершения тестовой оплаты.</p>}
    {error && <p role="alert">{error}</p>}
    {view?.confirmationUrl && <a className="block underline" href={view.confirmationUrl} rel="noreferrer">Перейти к тестовой оплате</a>}
    {view?.status !== 'succeeded' && view?.status !== 'canceled' && <button type="button" disabled={busy}
      className="px-5 py-3 bg-primary text-primary-foreground rounded-pill disabled:opacity-50" onClick={check}>
      {busy ? 'Проверяем…' : view || returnFromProvider || error ? 'Проверить тестовую оплату' : 'Начать тестовую оплату'}
    </button>}
  </section>
}
