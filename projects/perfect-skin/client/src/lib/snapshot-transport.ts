type TransportWindow = Pick<Window & typeof globalThis, 'fetch' | 'Request' | 'XMLHttpRequest'>

interface Installation {
  owners: number
  restore(): void
}

// Keep ownership shared across dev module replacement.
const registryKey = Symbol.for('perfect-skin.snapshot-transport')
const registry = globalThis as typeof globalThis & {
  [registryKey]?: WeakMap<TransportWindow, Installation>
}
const isRead = (method: string) => method === 'GET' || method === 'HEAD'
const readOnly = () => new DOMException('Запись недоступна в режиме снимка', 'SecurityError')

/** The caller owns one lease. Repeated cleanup of that lease has no effect. */
export function installSnapshotTransport(target: TransportWindow = window): () => void {
  const installations = registry[registryKey] ??= new WeakMap<TransportWindow, Installation>()
  let installation = installations.get(target)
  if (!installation) {
    installation = patchTransport(target)
    installations.set(target, installation)
  }
  const lease = installation
  lease.owners++
  let released = false
  return () => {
    if (released) return
    released = true
    if (--lease.owners > 0) return
    lease.restore()
    installations.delete(target)
  }
}

function patchTransport(target: TransportWindow): Installation {
  const { fetch: nativeFetch, Request: NativeRequest, XMLHttpRequest: NativeXHR } = target
  const guardedFetch: typeof fetch = async (input, init) => {
    // Use the browser's Request conversion for RequestInit precedence, foreign
    // Requests, and body validation. Pass only the checked Request to dispatch.
    const request = new NativeRequest(input, init)
    if (!isRead(request.method)) throw readOnly()
    return nativeFetch.call(target, request)
  }

  const prototype = NativeXHR.prototype
  const { open, send, abort } = prototype
  const readyState = Object.getOwnPropertyDescriptor(prototype, 'readyState')!.get!
  const canSend = new WeakMap<XMLHttpRequest, boolean>()

  const guardedOpen = function (this: XMLHttpRequest, ...args: [
    string, string | URL, boolean?, (string | null)?, (string | null)?,
  ]) {
    Reflect.apply(readyState, this, []) // Validate the native receiver before method conversion.
    if (args.length < 2) return Reflect.apply(open, this, args)
    const method = `${args[0]}`
    if (!isRead(method.toUpperCase())) {
      canSend.set(this, false)
      Reflect.apply(abort, this, [])
      throw readOnly()
    }

    const previous = canSend.get(this)
    // A synchronous readystatechange listener may call send during open.
    canSend.set(this, true)
    try {
      return Reflect.apply(open, this, [method, ...args.slice(1)])
    } catch (error) {
      if (previous === undefined) canSend.delete(this)
      else canSend.set(this, previous)
      throw error
    }
  }

  const guardedSend: XMLHttpRequest['send'] = function (
    this: XMLHttpRequest, ...args: Parameters<XMLHttpRequest['send']>
  ) {
    const state = Reflect.apply(readyState, this, [])
    const allowed = canSend.get(this)
    if (allowed === false || (allowed === undefined && state === NativeXHR.OPENED)) {
      Reflect.apply(abort, this, [])
      throw readOnly()
    }
    return Reflect.apply(send, this, args)
  }

  target.fetch = guardedFetch
  prototype.open = guardedOpen
  prototype.send = guardedSend
  return {
    owners: 0,
    restore() {
      if (target.fetch === guardedFetch) target.fetch = nativeFetch
      if (prototype.open === guardedOpen) prototype.open = open
      if (prototype.send === guardedSend) prototype.send = send
    },
  }
}
