// Bake 的 vite.config.ts (0.0.7+ runtime). 已经 inline 了 rh-visual-edit 的
// rhSourcePlugin —— 模型不需要再调 rh-visual-edit skill 装它.
//
// ⚠️ 整体 Write 覆盖本文件是禁忌. 改时用 Read + Edit 局部改:
//   - 加 alias / 改 server 配置: 修对应字段
//   - 加别的 plugin: 在 plugins 数组里追加, 但 rhSourcePlugin() 必须在第 0 位 (enforce: 'pre' 保证它在 react/oxc 之前跑)
//   - 不要删 rhSourcePlugin 那段函数定义, 也不要删 @babel/parser / @babel/traverse / magic-string 这三个 import
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { parse as babelParse } from '@babel/parser'
import _traverse from '@babel/traverse'
import MagicString from 'magic-string'

// @babel/traverse 在不同 bundler 下 ESM/CJS interop 形态不一致, 兜底取 default.
const traverse = ((_traverse as any).default ?? _traverse) as typeof _traverse

// rh-visual-edit: 独立 Vite plugin, 给每个 JSX 元素加 data-rh-src="<rel>:<line>:<col>".
// 不依赖 @vitejs/plugin-react 的 babel hook (plugin-react v6+ 已切到 oxc, 不再接受 babel 选项).
function rhSourcePlugin() {
  return {
    name: 'rh-source',
    enforce: 'pre' as const,
    apply: 'serve' as const,
    transform(code: string, id: string) {
      const cleanId = id.split('?')[0]
      if (!/\.(jsx|tsx)$/.test(cleanId)) return null
      if (cleanId.includes('/node_modules/')) return null
      let ast: any
      try {
        ast = babelParse(code, {
          sourceType: 'module',
          allowReturnOutsideFunction: true,
          plugins: ['jsx', 'typescript'],
        })
      } catch {
        return null
      }
      const cwd = process.cwd()
      const rel = cleanId.startsWith(cwd + '/') ? cleanId.slice(cwd.length + 1) : cleanId
      const filename = rel.replace(/\\/g, '/')
      const ms = new MagicString(code)
      traverse(ast, {
        JSXOpeningElement(p: any) {
          const node = p.node
          const loc = node.loc
          if (!loc) return
          const exists = node.attributes.some(
            (a: any) => a.type === 'JSXAttribute' && a.name && a.name.name === 'data-rh-src',
          )
          if (exists) return
          const nameNode = node.name
          if (!nameNode || nameNode.end == null) return
          // TSX 里 <Foo<T> /> 合法; 必须插在 typeArguments 之后, 否则会变成
          // <Foo data-rh-src="..."<T> /> 导致 oxc/babel 解析失败.
          const insertEnd =
            (node.typeArguments && node.typeArguments.end) ??
            (node.typeParameters && node.typeParameters.end) ??
            nameNode.end
          ms.appendRight(
            insertEnd,
            ` data-rh-src="${filename}:${loc.start.line}:${loc.start.column}"`,
          )
        },
      })
      if (!ms.hasChanged()) return null
      return {
        code: ms.toString(),
        map: ms.generateMap({ hires: true, source: id }),
      }
    },
  }
}

// 预览路径前缀适配: 平台网关把 /app-preview/app-<id>/... 或 /p/app-<id>/...
// 直接透传到容器 8000, 但 Vite dev/preview 模式下 HTML/JS 引用的资源是绝对根路径
// (/@vite/client, /src/main.tsx, /node_modules/.vite/deps/...)。浏览器请求这些
// 不带前缀的路径会被网关 401 拦掉 → 白屏。
// 本插件:
//   1. 剥掉进站请求的前缀, 让 Vite 正常处理资源
//   2. 对 HTML / JS / CSS 响应, 把根绝对路径改写成带前缀的路径
function stripPreviewPrefix() {
  const prefixRe = /^(\/(?:app-preview|p)\/app-[0-9a-f]{32})(?=\/|$)/

  function rewriteBody(body: string, prefix: string, ct: string): string {
    // 已带此前缀的不重复改写; 保留协议相对 //cdn...
    const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // 1) HTML 属性: src="/x" href="/x"
    let out = body.replace(/(=["'])\/(?!\/)/g, `$1${prefix}/`)
    // 2) ESM 语句: from "/x"  import("/x")  import "/x"
    out = out.replace(/(from\s*["'])\/(?!\/)/g, `$1${prefix}/`)
    out = out.replace(/(import\s*\(\s*["'])\/(?!\/)/g, `$1${prefix}/`)
    out = out.replace(/(import\s*["'])\/(?!\/)/g, `$1${prefix}/`)
    // 3) 动态 new URL("/x", ...) / sourceMappingURL 等
    out = out.replace(/(url\(\s*["']?)\/(?!\/)/gi, `$1${prefix}/`)
    // 4) 防止把已经带 prefix 的路径再套一层 (极端情况)
    out = out.replace(new RegExp(esc + esc, 'g'), prefix)
    // CSS 文本同样走 url() 规则; HTML 额外处理内联 script 已覆盖
    if (ct.includes('text/html')) {
      // 内联 module script 里的绝对 import (属性改写覆盖不到 from "...")
      // 上面 from/import 规则已覆盖
    }
    return out
  }

  function install(server: any) {
    server.middlewares.use((req: any, res: any, next: any) => {
      const rawUrl = String(req.url || '')
      const m = rawUrl.match(prefixRe)
      if (!m) return next()
      const prefix = m[1]
      const stripped = rawUrl.slice(prefix.length) || '/'
      req.url = stripped

      const origWrite = res.write.bind(res)
      const origEnd = res.end.bind(res)
      const chunks: Buffer[] = []
      let ended = false
      res.write = (chunk: any, ..._rest: any[]) => {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        return true
      }
      res.end = (chunk: any, ..._rest: any[]) => {
        if (ended) return res
        ended = true
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        const ct = String(res.getHeader('content-type') || '')
        const body = Buffer.concat(chunks).toString('utf8')
        const shouldRewrite =
          ct.includes('text/html') ||
          ct.includes('javascript') ||
          ct.includes('ecmascript') ||
          ct.includes('css') ||
          ct.includes('json') ||
          // Vite 某些中间响应没带完整 content-type
          /\.(?:html?|m?js|tsx?|jsx?|css)(?:\?|$)/i.test(stripped)

        if (shouldRewrite && body && !body.startsWith('\x00')) {
          try {
            const rewritten = rewriteBody(body, prefix, ct)
            const buf = Buffer.from(rewritten, 'utf8')
            res.setHeader('content-length', buf.length)
            origWrite(buf)
            return origEnd()
          } catch {
            // fallthrough
          }
        }
        if (chunks.length) chunks.forEach((c) => origWrite(c))
        return origEnd()
      }
      next()
    })
  }

  return {
    name: 'strip-preview-prefix',
    enforce: 'pre' as const,
    configureServer: install,
    configurePreviewServer: install,
  }
}

export default defineConfig({
  // 绝对路径 base：根域名部署(douyaai.apps.vibex.cn)时，/console/xxx 等深层路由刷新
  // 不会把资源解析成 /console/assets/ 导致 404。预览子路径由 stripPreviewPrefix 插件处理。
  base: '/',
  plugins: [rhSourcePlugin(), stripPreviewPrefix(), react()],
  resolve: {
    // 强制全项目共用同一份 React，避免嵌套 node_modules 导致 hooks 失效白屏
    dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      'react-dom/client': path.resolve(__dirname, 'node_modules/react-dom/client.js'),
    },
  },
  server: {
    allowedHosts: ['.runninghub.cn', '.vibex.cn'],
    host: '0.0.0.0',
    port: 8000,
    strictPort: true,
    // 本地/容器内把 /__pb 和 VibeX 子路径 /app-preview/app-xxx/__pb 都转到 PocketBase
    proxy: {
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/__pb': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}\/__pb/, ''),
      },
      '/__pb': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/__pb/, ''),
      },
      // 豆芽/绿芽历史客户端 base_url 常配成 origin + /api/douya 或 /v1（不带 __pb）
      // 必须把这些路径反代到 PocketBase，否则会落到前端 404，被客户端显示成 HTTP 400
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/api/(douya|lvya|mj|openai)': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/v1': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '^/api/(douya|lvya|mj|openai)': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/api/admin': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '/api/admin': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },

      '^/(?:app-preview|p)/app-[0-9a-f]{32}/api/aigc': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '/api/aigc': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },
      '/v1': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 8000,
    proxy: {
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/__pb': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}\/__pb/, ''),
      },
      '/__pb': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/__pb/, ''),
      },
      // 豆芽/绿芽历史客户端 base_url 常配成 origin + /api/douya 或 /v1（不带 __pb）
      // 必须把这些路径反代到 PocketBase，否则会落到前端 404，被客户端显示成 HTTP 400
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/api/(douya|lvya|mj|openai)': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/v1': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '^/api/(douya|lvya|mj|openai)': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },
      '^/(?:app-preview|p)/app-[0-9a-f]{32}/api/admin': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '/api/admin': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },

      '^/(?:app-preview|p)/app-[0-9a-f]{32}/api/aigc': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}/, ''),
      },
      '/api/aigc': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },
      '/v1': {
        target: 'http://127.0.0.1:7000',
        changeOrigin: true,
      },
    },
  },
})
