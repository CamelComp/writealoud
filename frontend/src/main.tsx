import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyLocale, readLocale } from './app/i18n'
import { applyLook, readLook } from './app/look'

// Set the look and language before the first paint, so the page never flashes the other one.
applyLook(readLook())
applyLocale(readLocale())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
