import React from 'react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/mobile.css'
import App from './App.jsx'

// Scrolling the mouse wheel while a number input happens to be focused
// silently changes its value in every browser — blur it on wheel instead, so
// scrolling the page never edits an amount field by accident. Attached once
// at the document level (capture phase) so it covers every number input
// app-wide without touching each one individually.
document.addEventListener(
  'wheel',
  (e) => {
    if (document.activeElement?.tagName === 'INPUT' && document.activeElement.type === 'number') {
      document.activeElement.blur()
    }
  },
  { passive: true, capture: true }
)

// Installable app: the service worker (public/sw.js) only shows an offline
// page when there's no internet — nothing is cached. Production builds only,
// so it never gets in the way of the dev server.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
