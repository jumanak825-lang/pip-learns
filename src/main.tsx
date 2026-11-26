import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { StateProvider } from './state'
import { fb, isConfigured } from './firebase'
import { ErrorBoundary } from './components/ErrorBoundary'

if (isConfigured) fb()
if (import.meta.env.DEV) void import('./dev/hooks')
// Offline mode (production only): the service worker caches the app shell.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('[pip] offline mode unavailable', String(e)))
  })
}
// Dev only: /?crash=1 throws once so the Crashlytics pipeline can be checked end to end.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('crash'))
  setTimeout(() => {
    throw new Error('Pip Crashlytics test error (dev)')
  }, 1500)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <StateProvider>
        <App />
      </StateProvider>
    </ErrorBoundary>
  </StrictMode>,
)
