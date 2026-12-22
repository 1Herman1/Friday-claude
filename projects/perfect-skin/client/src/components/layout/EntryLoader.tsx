import { Component, type ReactNode } from 'react'
import './entry-loader.css'

/** Only mounted while an actual JS module is pending; never waits for media. */
export function EntryLoader() {
  return (
    <div className="ps-entry-loader" role="status" aria-label="Загрузка Perfect Skin" aria-live="polite">
      <img src="/logo/favicon-192.png?v=ps14" width="64" height="64" alt="" />
      <span className="ps-entry-loader__brand">Perfect Skin</span>
      <span className="ps-entry-loader__label">Загрузка…</span>
    </div>
  )
}

/** A failed lazy module must replace the loading state, not trap the customer. */
export class EntryBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidMount() {
    document.getElementById('ps-boot')?.remove()
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="ps-entry-loader" role="alert">
          <img src="/logo/favicon-192.png?v=ps14" width="64" height="64" alt="" />
          <span className="ps-entry-loader__brand">Perfect Skin</span>
          <p>Не удалось загрузить страницу.</p>
          <button className="ps-entry-loader__retry" onClick={() => window.dispatchEvent(new Event('ps:retry-entry'))}>Повторить загрузку</button>
        </div>
      )
    }
    return this.props.children
  }
}
