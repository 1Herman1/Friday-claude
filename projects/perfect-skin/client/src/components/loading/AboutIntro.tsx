export function AboutIntro() {
  return (
        <header className="grid grid-cols-1 gap-y-6 md:grid-cols-12 md:gap-x-8 md:gap-y-8">
          <h1 className="max-w-[20ch] text-display hyphens-auto md:col-span-12 [text-wrap:balance]">
            Perfect&nbsp;Skin — пространство экспертной заботы о&nbsp;вашей коже
          </h1>
          <p className={'md:col-start-5 md:col-span-8 xl:col-start-6 xl:col-span-7 max-w-prose text-lead text-foreground [text-wrap:pretty]'}>
            Мы — команда единомышленников, которая верит: красота кожи начинается с глубокого понимания её
            потребностей. Сегодня мы представляем два бренда профессиональной косметики — ISSEIMI и&nbsp;GLACÉE
            Skincare. В будущем коллекция пополнится и другими марками, но уже сейчас мы готовы предложить
            средства, которые работают на результат.
          </p>
        </header>
  )
}
