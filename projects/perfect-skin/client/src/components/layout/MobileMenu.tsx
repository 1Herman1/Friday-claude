import { ConsultationLink } from '@/context/ConsultationContext'
import { Link } from 'react-router-dom'
import { IconClose } from '@/components/icons'
import { useRef, type RefObject } from 'react'
import { useDialog } from '@/hooks/useDialog'

interface MobileMenuProps {
  isOpen: boolean
  onClose: () => void
  returnFocusTo: RefObject<readonly (HTMLElement | null)[]>
}

const navItems = [
  { label: 'Каталог', href: '/catalog' },
  { label: 'Мои заказы', href: '/orders' },
  { label: 'Бренды', href: '/brands' },
  { label: 'Специалистам', href: '/pro' },
  { label: 'О компании', href: '/about' },
  { label: 'Контакты', href: '/contacts' },
]

export function MobileMenu({ isOpen, onClose, returnFocusTo }: MobileMenuProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const { dialogRef } = useDialog(isOpen, onClose, closeRef, returnFocusTo)

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-foreground/40 backdrop-blur-[2px] z-40 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Clip without a scroll container: focus/history must not pull a closed drawer back into view. */}
      <div
        className="fixed inset-0 z-50 overflow-clip pointer-events-none"
        data-consultation-transient
        aria-hidden={!isOpen}
        ref={element => { if (element) element.inert = !isOpen }}
      >
      <div
        ref={dialogRef}
        role={isOpen ? 'dialog' : undefined} aria-modal={isOpen || undefined} aria-label={isOpen ? 'Меню' : undefined}
        className={`absolute right-0 top-0 bottom-0 w-[calc(100%-48px)] max-w-sm overflow-y-auto overscroll-contain bg-background shadow-lg transform transition-transform duration-300 ease-out ${isOpen ? 'pointer-events-auto' : ''} ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="p-6 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
          <button
            ref={closeRef}
            onClick={onClose}
            className="absolute top-[calc(env(safe-area-inset-top)+1rem)] right-4 w-11 h-11 flex items-center justify-center text-foreground hover:bg-muted rounded-full transition-colors duration-200 focus-visible:outline-ring"
            aria-label="Закрыть меню"
          >
            <IconClose />
          </button>

          <nav className="flex flex-col mt-10">
            {navItems.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                className="font-heading font-semibold text-[1.125rem] text-foreground hover:text-primary active:text-primary transition-colors duration-200 focus-visible:outline-ring py-3 border-b border-border/70 last:border-b-0"
                onClick={onClose}
              >
                {item.label}
              </Link>
            ))}
            <ConsultationLink onClick={onClose} className="py-3 font-heading font-semibold text-[1.125rem]">Консультация косметолога</ConsultationLink>
            <p className="text-body-sm text-muted-foreground">Поможем подобрать уход и средства</p>
          </nav>

          <div className="border-t border-border mt-6 pt-6">
            <p className="text-label font-sans font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              Связаться с нами
            </p>
            <a
              href="tel:+74951832848"
              className="text-body-sm font-sans text-foreground hover:text-primary transition-colors duration-200 focus-visible:outline-ring flex items-center min-h-11"
            >
              +7 (495) 183-28-48
            </a>
            <a
              href="mailto:mail@perfect-skin.shop"
              className="text-body-sm font-sans text-foreground hover:text-primary transition-colors duration-200 focus-visible:outline-ring flex items-center min-h-11"
            >
              mail@perfect-skin.shop
            </a>
          </div>
        </div>
      </div>
      </div>
    </>
  )
}
