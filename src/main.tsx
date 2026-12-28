import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { getBasename } from './lib/pb'
import { ensureScopedTokenSilent } from './lib/rhLogin'
import './index.css'
import App from './App.tsx'
import './_rh_session_bootstrap'

// 构建版本标识：每次发布改动此值，强制 bundle 内容哈希变化，
// 绕过 immutable 长缓存，确保浏览器加载最新代码。
;(window as any).__DOUYA_BUILD__ = '20260913-route-lazy-split'

if (import.meta.env.DEV) import('./_rh_inspect').catch(() => undefined)

try { ensureScopedTokenSilent().catch(() => false) } catch {}

function showBootError(el: HTMLElement, msg: string) {
  el.innerHTML = `<div style="min-height:100vh;display:grid;place-items:center;background:#ededed;color:#111;font-family:system-ui,sans-serif;padding:24px">
    <div style="max-width:420px;width:100%;background:#fff;border:1px solid #e5e5e5;border-radius:16px;padding:24px;box-shadow:0 8px 30px rgba(0,0,0,.06)">
      <div style="font-size:20px;font-weight:800;margin-bottom:8px">页面启动失败</div>
      <div style="font-size:13px;color:#666;margin-bottom:12px;word-break:break-all">${msg}</div>
      <button onclick="location.reload()" style="width:100%;height:44px;border:0;border-radius:10px;background:#05c46b;color:#fff;font-weight:700;cursor:pointer">刷新页面</button>
    </div>
  </div>`
}

const rootEl = document.getElementById('root')
if (!rootEl) {
  document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-items:center;background:#ededed;font-family:system-ui,sans-serif">页面容器丢失，请强制刷新</div>'
} else {
  try {
    createRoot(rootEl).render(
      <StrictMode>
        <BrowserRouter basename={getBasename()}>
          <App />
        </BrowserRouter>
      </StrictMode>,
    )
  } catch (err) {
    showBootError(rootEl, err instanceof Error ? err.message : String(err || 'unknown'))
  }
}

// 捕获模块加载后的运行时错误（否则仍可能静默白屏）
window.addEventListener('error', (e) => {
  const el = document.getElementById('root')
  if (!el) return
  // 已有业务内容则不覆盖
  if (el.querySelector('header, main, .min-h-screen, [data-app-ready]')) return
  const msg = (e.error && e.error.message) || e.message || '脚本错误'
  if (msg && /Loading module|Failed to fetch|useState|createRoot|ChunkLoadError/i.test(String(msg))) {
    showBootError(el, String(msg))
  }
})
