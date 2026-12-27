import type { OrderConfirmationEmailState } from '@ps/shared'

function notice(state?: OrderConfirmationEmailState): string {
  switch (state) {
    case 'disabled': return 'Подтверждение по email отключено.'
    case 'unavailable': return 'Email получателя не указан — письмо не отправлено.'
    case 'failed': return 'Не удалось отправить подтверждение по email.'
    case 'preview': return 'Только предпросмотр письма — email не отправлен.'
    case 'smtp_accepted': return 'Почтовый сервер принял письмо. Доставка получателю не подтверждена.'
    default: return 'Статус отправки письма неизвестен.'
  }
}

export function OrderConfirmationNotice({ state }: { state?: OrderConfirmationEmailState }) {
  return <p role="status" className="text-body-sm text-muted-foreground mb-8">
    {notice(state)} Заказ уже создан, оформлять его повторно не нужно.
  </p>
}
