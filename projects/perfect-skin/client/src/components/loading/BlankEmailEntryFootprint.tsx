import { AD_CONSENT_TEXT } from '@/lib/consent-texts'

export function BlankEmailEntryFootprint() {
  return (<div>
            <h1 className="text-lg font-heading font-semibold text-foreground mb-1">Введите email</h1>
            <div className="mb-4">
              <span className="block text-sm font-semibold text-foreground mb-2">Email</span>
              <div className="w-full px-4 py-3 text-base rounded-pill border border-border-strong bg-muted min-h-11"><span className="invisible">&nbsp;</span></div>
              <p className="text-xs mt-2 min-h-[1.25rem] text-muted-foreground">Пришлём код для входа — пароль не нужен</p>
            </div>
            <div className="flex items-start gap-3 mb-4">
              <span className="w-5 h-5 mt-0.5 flex-shrink-0 rounded border border-border-strong bg-muted" />
              <span className="text-sm text-foreground leading-snug">Согласен на обработку персональных данных согласно{' '}<span className="text-primary underline underline-offset-2">Политике обработки данных</span></span>
            </div>
            <div className="flex items-start gap-3 min-h-11 mb-4">
              <span className="w-5 h-5 mt-0.5 flex-shrink-0 rounded border border-border-strong bg-muted" />
              <span className="text-sm text-foreground leading-snug">{AD_CONSENT_TEXT}</span>
            </div>
            <div className="w-full px-6 py-3 bg-muted text-muted-foreground font-bold rounded-pill min-h-11 flex items-center justify-center">Получить код</div>
          </div>)
}
