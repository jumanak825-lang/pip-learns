import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { StateProvider } from './state'
import { fb, isConfigured } from './firebase'

if (isConfigured) fb()
if (import.meta.env.DEV) void import('./dev/hooks')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StateProvider>
      <App />
    </StateProvider>
  </StrictMode>,
)
