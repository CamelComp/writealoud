import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyLocale, readLocale } from './app/i18n'

// Set the language before the first paint, so the page never flashes another one.
applyLocale(readLocale())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
