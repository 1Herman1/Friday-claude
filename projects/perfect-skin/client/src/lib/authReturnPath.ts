const DEFAULT_RETURN_PATH = '/orders'

export function authReturnPath(value: string | null, origin: string): string {
  if (!value || /[\s\\\u0000-\u001f\u007f-\u009f]/u.test(value)) return DEFAULT_RETURN_PATH

  try {
    const base = new URL(origin)
    if (base.protocol !== 'https:' && base.protocol !== 'http:') return DEFAULT_RETURN_PATH

    // Validate original escapes/UTF-8 once. A percent introduced by %25 in
    // query/fragment data is not a malformed escape in the original input.
    decodeURIComponent(value)
    const pathname = value.split(/[?#]/u, 1)[0]
    let data = decodeURIComponent(value.slice(pathname.length))
    for (let depth = 0; depth < 8; depth++) {
      if (/[\\\u0000-\u001f\u007f-\u009f]/u.test(data)
        || /%(?:5c|0[0-9a-f]|1[0-9a-f]|7f)|%c2%(?:8[0-9a-f]|9[0-9a-f])/iu.test(data)) return DEFAULT_RETURN_PATH
      const unwrapped = data.replace(/%25/giu, '%')
      if (unwrapped === data) break
      if (depth === 7) return DEFAULT_RETURN_PATH
      data = unwrapped
    }

    let inspected = pathname
    for (let depth = 0; depth < 8; depth++) {
      if (!/^\/(?!\/)/u.test(inspected) || /[\s\\\u0000-\u001f\u007f-\u009f]/u.test(inspected)
        || /%2f/iu.test(inspected)) return DEFAULT_RETURN_PATH

      const parsed = new URL(inspected, base.origin)
      if (parsed.origin !== base.origin || parsed.username || parsed.password
        || !/^\/(?!\/)/u.test(parsed.pathname)) return DEFAULT_RETURN_PATH

      const decoded = decodeURIComponent(inspected)
      if (decoded === inspected) {
        const destination = new URL(value, base.origin)
        if (destination.origin !== base.origin || destination.username || destination.password
          || !/^\/(?!\/)/u.test(destination.pathname)) return DEFAULT_RETURN_PATH
        return destination.pathname + destination.search + destination.hash
      }
      inspected = decoded
    }
  } catch {
    return DEFAULT_RETURN_PATH
  }

  return DEFAULT_RETURN_PATH
}
