import { mediaQuery } from '@/lib/browser-capabilities'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

export interface ChipItem {
  id: string
  label: string
}

interface SectionChipsProps {
  items: ChipItem[]
}

function currentSection(sections: HTMLElement[]): string | null {
  const line = window.innerHeight * 0.4
  let current: string | null = null
  for (const section of sections) {
    const rect = section.getBoundingClientRect()
    if (rect.top > line) break
    if (rect.bottom > line) return section.id
    current = section.id
  }
  return current
}

export function SectionChips({ items }: SectionChipsProps) {
  const [active, setActive] = useState<string | null>(null)
  const navRef = useRef<HTMLElement>(null)
  const idsKey = items.map(item => item.id).join(' ')

  useEffect(() => {
    const sections = idsKey
      .split(' ')
      .map(id => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null)
    let frame: number | null = null
    const update = () => {
      frame = null
      setActive(currentSection(sections))
    }
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [idsKey])

  useEffect(() => {
    if (!active) return
    const chip = navRef.current?.querySelector<HTMLAnchorElement>(`a[href="#${active}"]`)
    if (!chip) return
    const rect = chip.getBoundingClientRect()
    // Чип не полностью во вьюпорте по вертикали — scrollIntoView подвинул бы страницу
    if (rect.top < 0 || rect.bottom > window.innerHeight) return
    chip.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [active])

  if (items.length === 0) return null

  const handleClick = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const section = document.getElementById(id)
    if (!section) return
    event.preventDefault()
    const reduceMotion = mediaQuery('(prefers-reduced-motion: reduce)').matches
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    history.replaceState(history.state, '', `#${id}`)
    setActive(id)
    section.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }

  return (
    <nav
      ref={navRef}
      aria-label="Разделы карточки"
      className="sticky top-[var(--header-sticky-top,var(--header-h,72px))] z-20 -mx-6 overflow-x-auto bg-background/95 px-6 py-2 backdrop-blur-sm [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
    >
      <ul role="list" className="flex w-max gap-2 md:w-auto md:flex-wrap">
        {items.map(item => {
          const isActive = item.id === active
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                onClick={event => handleClick(event, item.id)}
                aria-current={isActive ? 'location' : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-pill border px-4 text-body-sm font-semibold transition-transform duration-160 active:scale-100 motion-reduce:transition-none ${
                  isActive
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border-strong text-foreground hover:border-primary'
                }`}
              >
                {item.label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
