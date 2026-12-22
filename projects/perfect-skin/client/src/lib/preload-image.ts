export function preloadImage(src: string, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise<void>((resolve) => {
    const image = new Image()
    const finish = () => {
      image.onload = image.onerror = null
      signal.removeEventListener('abort', finish)
      if (signal.aborted) image.removeAttribute('src')
      resolve()
    }
    image.setAttribute('fetchpriority', 'high')
    image.onload = image.onerror = finish
    signal.addEventListener('abort', finish, { once: true })
    image.src = src
  })
}
