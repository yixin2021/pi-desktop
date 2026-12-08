import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { installWebBridge } from './web-bridge'
import './styles/tokens.css'
import './styles/app.css'
import './styles/web.css'

installWebBridge()
document.documentElement.dataset.runtime = window.pi.runtime

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
