// Declared FAKE DOM host only. React, react-dom, hooks and product modules are real.
// No browser, layout engine, event loop emulation, sockets or network.
class FakeNode {
  constructor(type, name, doc, text = '') {
    this.nodeType = type; this.nodeName = name; this.ownerDocument = doc
    this.parentNode = null; this.childNodes = []; this.nodeValue = text
    this.attributes = {}; this.style = {}; this.namespaceURI = 'http://www.w3.org/1999/xhtml'
    this.tagName = name; this.listeners = new Map()
  }
  appendChild(node) { return this.insertBefore(node, null) }
  insertBefore(node, before) {
    if (node.parentNode) node.parentNode.removeChild(node)
    const index = before ? this.childNodes.indexOf(before) : this.childNodes.length
    if (index < 0) throw Error('FAKE DOM missing insertion anchor')
    this.childNodes.splice(index, 0, node); node.parentNode = this; return node
  }
  removeChild(node) {
    const index = this.childNodes.indexOf(node)
    if (index < 0) throw Error('FAKE DOM missing child')
    this.childNodes.splice(index, 1); node.parentNode = null; return node
  }
  get firstChild() { return this.childNodes[0] ?? null }
  get lastChild() { return this.childNodes.at(-1) ?? null }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map(n => n.textContent).join('') }
  set textContent(value) {
    if (this.nodeType === 3) { this.nodeValue = String(value); return }
    for (const child of this.childNodes) child.parentNode = null
    this.childNodes = []
    if (value !== '') this.appendChild(this.ownerDocument.createTextNode(String(value)))
  }
  setAttribute(name, value) { this.attributes[name] = String(value) }
  removeAttribute(name) { delete this.attributes[name] }
  getAttribute(name) { return this.attributes[name] ?? null }
  get disabled() { return this.getAttribute('disabled') !== null }
  set disabled(value) { if (value) this.setAttribute('disabled', ''); else this.removeAttribute('disabled') }
  focus() { this.ownerDocument.activeElement = this }
  closest(selector) {
    for (let node = this; node; node = node.parentNode) {
      if (selector === '[data-drawer-row]' && node.getAttribute('data-drawer-row') !== null) return node
    }
    return null
  }
  addEventListener(name, listener) { this.listeners.set(name, listener) }
  removeEventListener(name) { this.listeners.delete(name) }
  contains(node) { return node === this || this.childNodes.some(child => child.contains(node)) }
}

export function installDOM() {
  const document = new FakeNode(9, '#document', null)
  document.ownerDocument = document
  document.createElement = name => new FakeNode(1, name.toUpperCase(), document)
  document.createElementNS = (ns, name) => {
    const node = document.createElement(name); node.namespaceURI = ns; return node
  }
  document.createTextNode = value => new FakeNode(3, '#text', document, value)
  document.documentElement = document.createElement('html')
  document.body = document.createElement('body')
  document.documentElement.appendChild(document.body)
  document.activeElement = document.body
  const window = {
    document, HTMLElement: FakeNode, HTMLIFrameElement: class {},
    addEventListener() {}, removeEventListener() {},
    getSelection: () => null, location: { origin: 'https://fake.invalid' },
  }
  document.defaultView = window
  globalThis.document = document; globalThis.window = window
  globalThis.HTMLElement = FakeNode
  globalThis.requestAnimationFrame = callback => setTimeout(()=>callback(performance.now()),1)
  globalThis.cancelAnimationFrame = clearTimeout
  const container = document.createElement('div'); document.body.appendChild(container)
  return container
}

export function nodes(root, predicate) {
  return [...(predicate(root) ? [root] : []), ...root.childNodes.flatMap(child => nodes(child, predicate))]
}
export function click(node) {
  if (!node || node.disabled) throw Error('FAKE DOM cannot click missing/disabled node')
  const key = Object.keys(node).find(key => key.startsWith('__reactProps$'))
  if (!key || !node[key].onClick) throw Error('Mounted React handler missing')
  // Invoke the actual mounted React callback; delegated browser events are not claimed.
  return node[key].onClick()
}
