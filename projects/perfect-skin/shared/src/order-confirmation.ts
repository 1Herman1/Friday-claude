// Initial POST /orders attempt only; SMTP acceptance is not recipient delivery.
export type OrderConfirmationEmailState = 'disabled' | 'unavailable' | 'failed' | 'preview' | 'smtp_accepted'
