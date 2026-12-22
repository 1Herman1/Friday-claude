import { z } from 'zod'

export const consultationFormSchema = z.object({
  name: z.string().trim().max(80),
  phone: z.string().trim().regex(/^[+\d\s().-]+$/, 'Номер должен содержать 10–15 цифр')
    .refine(value => { const digits = value.replace(/\D/g, ''); return digits.length >= 10 && digits.length <= 15 }, 'Номер должен содержать 10–15 цифр'),
  email: z.union([z.literal(''), z.string().email('Проверьте email').max(120)]),
  concern: z.string().trim().max(80),
  message: z.string().trim().max(1000),
  consentPd: z.literal(true, { errorMap: () => ({ message: 'Необходимо согласие на обработку персональных данных' }) }),
  consentHealth: z.literal(true, { errorMap: () => ({ message: 'Необходимо согласие на обработку сведений о состоянии кожи' }) }),
})
export type ConsultationPrefill = { concern?: string; source?: string }
export const CONSULTATION_TELEGRAM = 'https://t.me/isseimi_and_glacee'
