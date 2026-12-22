import { useState, type KeyboardEvent } from 'react'
import { NoImage } from '@/components/catalog/NoImage'
import './product-gallery.css'

interface ProductGalleryProps {
  images?: readonly string[]
  image?: string | null
  name: string
  positionLabels?: readonly string[]
}

export function ProductGallery({ images = [], image, name, positionLabels }: ProductGalleryProps) {
  const validImages = images.filter(src => Boolean(src?.trim()))
  const photos = [...new Set((validImages.length ? validImages : [image]).filter((src): src is string => Boolean(src?.trim())))]
  // A selected URL cannot silently select a different frame when inputs change.
  const [selected, setSelected] = useState<string | null>(null)
  const index = Math.max(0, photos.indexOf(selected || ''))
  const [failed, setFailed] = useState<string | null>(null)
  const positions = photos.length === 3 && positionLabels?.length === 3
    && positionLabels.every(label => label.trim()) && new Set(positionLabels).size === 3 ? positionLabels : null
  const selectByKey = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const next = event.key === 'ArrowRight' ? Math.min(2, i + 1) : event.key === 'ArrowLeft' ? Math.max(0, i - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? 2 : null
    if (next === null) return
    event.preventDefault()
    setSelected(photos[next])
    const target = event.currentTarget.parentElement?.children.item(next)
    if (target instanceof HTMLButtonElement) target.focus()
  }
  if (!photos.length) return <NoImage aspectRatio="aspect-square" />
  const current = photos[index]
  return (
    <section className={`product-gallery${positions ? ' product-gallery--positions' : ''}`} aria-label={`Фотографии: ${name}`}>
      {!positions && photos.length > 1 && (
        <div className="product-gallery__thumbnails" role="group" aria-label="Выбрать фотографию">
          {photos.map((src, i) => (
            <button type="button" key={src} onClick={() => setSelected(src)} aria-pressed={i === index} aria-label={`Фото ${i + 1} из ${photos.length}`}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <div className="product-gallery__stage">
        {failed === current ? <div className="product-gallery__error" role="status">Не удалось загрузить фото. Выберите другой кадр.</div> : (
          <img data-gallery-main src={current} alt={`${name} — ${positions ? positions[index] : `фото ${index + 1} из ${photos.length}`}`} onError={() => setFailed(current)} />
        )}
        {photos.length > 1 && (
          <div className="product-gallery__controls">
            <button type="button" aria-label="Предыдущее фото" disabled={index === 0} onClick={() => setSelected(photos[index - 1])}>←</button>
            {positions ? <div className="product-gallery__positions" role="group" aria-label="Три вида товара">
              {positions.map((label, i) => <button key={photos[i]} type="button" data-photo-position={i} aria-label={label}
                aria-pressed={i === index} onClick={() => setSelected(photos[i])} onKeyDown={event => selectByKey(event, i)}><span aria-hidden="true" /></button>)}
            </div> : <span aria-live="polite" aria-atomic="true">{index + 1} / {photos.length}</span>}
            <button type="button" aria-label="Следующее фото" disabled={index === photos.length - 1} onClick={() => setSelected(photos[index + 1])}>→</button>
          </div>
        )}
        {positions && <div className="product-gallery__position-caption">
          <span aria-live="polite" aria-atomic="true">{positions[index]}</span>
          <button type="button" aria-label="Вернуться к фронту" onClick={() => setSelected(photos[0])}>К фронту</button>
        </div>}
      </div>
    </section>
  )
}
