import { Link } from 'react-router-dom'
import employeePhoto from '@/assets/about/employee-photo'
import { useCountUp } from '@/hooks/useCountUp'
import { CareAction } from '@/components/about/CareAction'
import { HOME_THESES, STATS, type Stat } from '@/components/about/care-data'
import { LABEL, LINK_MORE } from '@/components/about/classes'

function StatItem({ stat }: { stat: Stat }) {
  const { ref, value } = useCountUp(stat.value)

  return (
    <li>
      <div ref={ref}>
        <span
          aria-hidden="true"
          className="block font-heading font-bold tabular-nums leading-none tracking-[-0.015em] text-[2.5rem] md:text-[3.5rem] lg:text-[4rem]"
          style={{ minWidth: `${String(stat.value).length + 1}ch` }}
        >
          {value}+
        </span>
        <span aria-hidden="true" className={`mt-2 block ${LABEL} text-accent-foreground`}>
          {stat.label}
        </span>
        <span className="sr-only">
          {stat.value}+ {stat.label}
        </span>
      </div>
    </li>
  )
}

export function AboutHome() {
  return (
    <section id="about" aria-labelledby="about-home-title" className="bg-background py-12 md:py-16">
      <div className="container-app grid grid-cols-1 gap-y-8 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:gap-x-8">
        <div className="lg:col-span-6 xl:col-span-5 lg:row-start-1">
          <p className={`${LABEL} text-primary`}>О компании</p>
          <h2 id="about-home-title" className="mt-3 text-h2 hyphens-auto [text-wrap:balance]">
            Пространство экспертной заботы о&nbsp;вашей коже
          </h2>
          <p className="mt-4 max-w-[46ch] text-body text-foreground [text-wrap:pretty]">
            Профессиональная косметика ISSEIMI и&nbsp;GLACÉE Skincare&nbsp;— и&nbsp;система заботы, которая
            помогает подобрать её правильно.
          </p>
        </div>

        <figure className="relative lg:col-start-7 lg:col-span-6 lg:row-start-1 lg:row-span-2 lg:self-start">
          <picture>
            <img
              src={employeePhoto}
              width={1122}
              height={1402}
              loading="lazy"
              decoding="async"
              alt="Косметолог наносит маску кистью"
              className="w-full aspect-[4/5] md:aspect-[4/3] lg:aspect-[4/5] object-cover object-top rounded-media"
            />
          </picture>
          <div className="relative z-[1] -mt-12 ml-6 w-fit max-w-[calc(100%-1.5rem)] rounded-block bg-accent text-accent-foreground p-6 lg:absolute lg:mt-0 lg:ml-0 lg:-left-8 lg:bottom-8 lg:p-8 xl:-left-16">
            <ul role="list" className="grid grid-cols-2 gap-6 lg:gap-8">
              {STATS.map((stat) => (
                <StatItem key={stat.label} stat={stat} />
              ))}
            </ul>
          </div>
        </figure>

        <ol className="border-t border-border lg:col-span-12 lg:grid lg:grid-cols-4 lg:gap-x-8">
          {HOME_THESES.map((item) => (
            <li
              key={item.n}
              className={`relative min-w-0 border-b border-border py-6 lg:border-b-0 ${item.n === '04' ? "lg:pl-8 lg:before:absolute lg:before:left-[-1rem] lg:before:top-6 lg:before:h-16 lg:before:w-px lg:before:bg-border lg:before:content-['']" : ''}`}
            >
              <span className="font-heading text-body-sm font-semibold tabular-nums text-muted-foreground">{item.n}</span>
              <h3 className="mt-3 font-heading text-lg font-semibold leading-snug normal-case">{item.title}</h3>
              <p className="mt-2 max-w-[46ch] text-body-sm text-muted-foreground">{item.text}</p>
              {item.action && <div className="mt-4"><CareAction action={item.action} /></div>}
              {item.n === '03' && (
                <Link to="/about" className={`mt-4 ${LINK_MORE}`}>
                  Подробнее о компании
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 ease-out group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                  >
                    →
                  </span>
                </Link>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
