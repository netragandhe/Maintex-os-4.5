import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { CLIENT_BRANDING } from './config/branding.js'

if (typeof document !== 'undefined') {
  document.title = CLIENT_BRANDING.tagline
    ? `${CLIENT_BRANDING.companyName} | ${CLIENT_BRANDING.tagline}`
    : CLIENT_BRANDING.companyName
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
