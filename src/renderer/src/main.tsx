import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { installWebBridge } from './web-bridge'
import { useAppStore } from './store/app-store'
import './styles/tokens.css'
import './styles/app.css'
import './styles/web.css'

installWebBridge()
document.documentElement.dataset.runtime = window.pi.runtime

// 开发期调试钩子：CDP/自动化可以直接读状态、触发会话切换，无点击验证用
if (process.env.NODE_ENV !== 'production') {
  ;(window as unknown as { __PI_STORE__?: unknown }).__PI_STORE__ = useAppStore
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
