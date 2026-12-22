import './snapshot-bootstrap'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { EntryBoundary } from './components/layout/EntryLoader'
import './index.css'
import './button-glow.css'
import { ButtonGlowLifetime } from './lib/button-glow-lifetime'
import { initPress } from './lib/press'

// A late import may still evaluate after its document has entered fatal recovery.
if (!document.getElementById('ps-boot')?.hasAttribute('data-failure')) {
  window.dispatchEvent(new Event('ps:entry-started'))
  initPress()

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <EntryBoundary><ButtonGlowLifetime /><App /></EntryBoundary>
    </React.StrictMode>,
  )
}
