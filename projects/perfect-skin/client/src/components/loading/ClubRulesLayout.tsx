import type { ReactNode } from 'react'

export function ClubRulesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="container-app py-12 md:py-20">
      <div className="max-w-xl">
        <h1 className="text-h3 md:text-h2 font-heading font-bold text-foreground mb-4 uppercase tracking-tight">
          Правила Бьюти-клуба
        </h1>
        <p className="text-body text-muted-foreground mb-8">Правила программы готовятся. Текст появится на этой странице до запуска клуба.</p>
        {children}
      </div>
    </div>
  )
}
