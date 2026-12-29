import { getPocketBaseUrl } from "./vibexPath"
import { ensureScopedTokenSilent, getRhAccessToken, vibexAuthHeaders } from "./rhLogin"

// 会话结构版本：用户对象字段变更（新增会员到期等）后，旧版 localStorage 缓存
// 会让页面一直显示过期数据。bump 此版本即可让旧缓存自动作废、强制从后端拉新。
const SESSION_VERSION = "v2"
const TOKEN_KEY = `douya_auth_token:${SESSION_VERSION}`
const USER_KEY = `douya_auth_user:${SESSION_VERSION}`
const LEGACY_TOKEN_KEY = "douya_auth_token"
const LEGACY_USER_KEY = "douya_auth_user"

type AuthResponse = {
  ok?: boolean
  token?: string
  user?: DouyaUser
  record?: DouyaUser
  error?: string
  message?: string
  code?: number | string
  msg?: string
}

export type DouyaUser = {
  id: string
  username: string
  email: string
  balance: number
  membership_tier: "free" | "gold" | "platinum" | "diamond"
  membership_tier_name: string
  membership_expires_at: string
  membership_active: boolean
  concurrency_limit: number
}

function authUrl(path: string): string {
  return `${getPocketBaseUrl()}${path}`
}

function isGatewayAuthPayload(data: AuthResponse | null | undefined): boolean {
  return Boolean(data && (data.code !== undefined || typeof data.msg === "string"))
}

function gatewayAuthMessage(data: AuthResponse): string {
  const raw = String(data.msg || data.message || data.error || "").toUpperCase()
  if (raw.includes("TOKEN_MISSION") || raw.includes("TOKEN_MISSING") || raw.includes("TOKEN_INVALID") || raw.includes("TOKEN")) {
    return "访问凭证失效，请刷新页面后重试；若仍失败，请先登录平台账号再登录豆芽"
  }
  return data.msg || data.message || data.error || "登录通道暂时不可用，请刷新后重试"
}

// 所有发给后端的请求都必须合并网关需要的平台令牌头
function mergeGatewayHeaders(extra?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...(extra || {}) }
  try {
    const gh = vibexAuthHeaders()
    Object.keys(gh).forEach((k) => { out[k] = gh[k] })
  } catch {}
  // 预览/发布域 (vibex.runninghub.cn) 网关校验 Authorization / Rh 令牌；
  // 沙箱域则走 X-Vibex-Scoped-Token。两者互不覆盖。
  try {
    if (!out["Authorization"] && !out["authorization"]) {
      const rh = getRhAccessToken()
      if (rh) out["Authorization"] = `Bearer ${rh.replace(/^Bearer\s+/i, "")}`
    }
  } catch {}
  return out
}

async function readAuthResponse(response: Response, fallback: string): Promise<AuthResponse> {
  const text = await response.text()
  let data: AuthResponse = {}
  if (text) {
    try {
      data = JSON.parse(text) as AuthResponse
    } catch {
      throw new Error(fallback)
    }
  }
  if (!response.ok) {
    if (isGatewayAuthPayload(data)) throw new Error(gatewayAuthMessage(data))
    throw new Error(data.error || data.message || fallback)
  }
  return data
}

async function postAuth(path: string, body: Record<string, string>, fallback: string): Promise<AuthResponse> {
  const doFetch = () => fetch(authUrl(path), {
    method: "POST",
    headers: mergeGatewayHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  })

  let response = await doFetch()
  if (response.status === 401 || response.status === 403) {
    const probe = await response.clone().json().catch(() => ({} as AuthResponse))
    if (isGatewayAuthPayload(probe)) {
      // 网关拦下：先尝试静默补令牌再重试一次（沙箱域生效；老域若已有 RH cookie 也会带上）
      await ensureScopedTokenSilent().catch(() => false)
      response = await doFetch()
    }
  }
  return readAuthResponse(response, fallback)
}

/**
 * 模块加载时迁移/清理旧版本会话：
 * - 旧版 token 仍可复用（避免升级后强制登出），迁到带版本号的新 key；
 * - 旧版 user 缓存直接丢弃（字段可能过期，比如会员等级/到期时间缺失），
 *   强制下一次 douyaMe() 从后端拉最新；
 * - 清除所有历史遗留 key。
 */
(function migrateLegacySession() {
  try {
    if (!localStorage.getItem(TOKEN_KEY)) {
      const legacyToken = localStorage.getItem(LEGACY_TOKEN_KEY)
      if (legacyToken) localStorage.setItem(TOKEN_KEY, legacyToken)
    }
    localStorage.removeItem(LEGACY_TOKEN_KEY)
    localStorage.removeItem(LEGACY_USER_KEY)
  } catch {}
})()

export function getDouyaToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || ""
  } catch {
    return ""
  }
}

/** 会话变更事件名：登录/登出/刷新用户信息后派发，供已挂载的组件同步状态。 */
export const DOUYA_SESSION_CHANGED = "douya:session-changed"

function notifySessionChanged() {
  try {
    window.dispatchEvent(new CustomEvent(DOUYA_SESSION_CHANGED))
  } catch {}
}

export function setDouyaSession(token: string, user: DouyaUser, opts?: { silent?: boolean }) {
  try {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {}
  if (!opts?.silent) notifySessionChanged()
}

export function clearDouyaSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    // 同时清理所有历史版本 / 遗留 key，避免旧版本残留导致退不干净
    const legacyKeys = [
      LEGACY_TOKEN_KEY,
      LEGACY_USER_KEY,
      "douya_auth_token:v1",
      "douya_auth_user:v1",
    ]
    legacyKeys.forEach((k) => {
      try { localStorage.removeItem(k) } catch {}
    })
    // 兜底：清掉所有 douya_ 前缀的会话 key
    try {
      const toRemove: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k && (k.startsWith("douya_auth_token") || k.startsWith("douya_auth_user"))) {
          toRemove.push(k)
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k))
    } catch {}
  } catch {}
  notifySessionChanged()
}

export function getDouyaUser(): DouyaUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/** 从后端响应中提取 user 对象（兼容 record/user 两种字段名） */
function extractUser(data: AuthResponse): DouyaUser | null {
  const src = data.user || data.record
  if (!src || !src.id) return null
  return {
    id: src.id,
    username: src.username || "",
    email: src.email || "",
    balance: typeof src.balance === "number" ? src.balance : 0,
    membership_tier: src.membership_tier || "free",
    membership_tier_name: src.membership_tier_name || "普通用户",
    membership_expires_at: src.membership_expires_at || "",
    membership_active: Boolean(src.membership_active),
    concurrency_limit: typeof src.concurrency_limit === "number" ? src.concurrency_limit : 0,
  }
}

export type LoginCaptcha = { token: string; svg: string; slide_code?: string }

/** 拉取人机安全验证凭证（登录/注册前置防刷；一次性，5 分钟有效） */
export async function fetchLoginCaptcha(): Promise<LoginCaptcha> {
  const response = await fetch(authUrl("/api/auth/login-captcha"), {
    headers: mergeGatewayHeaders({ Accept: "application/json" }),
    cache: "no-store",
  })
  const data = await response.json().catch(() => ({} as { ok?: boolean; token?: string; svg?: string; slide_code?: string }))
  if (!response.ok || !data.ok || !data.token) throw new Error("安全验证加载失败，请重试")
  return { token: String(data.token), svg: String(data.svg || ""), slide_code: data.slide_code ? String(data.slide_code) : undefined }
}

export async function douyaLogin(account: string, password: string, captcha?: LoginCaptcha & { answer: string }) {
  const data = await postAuth("/api/auth/login", {
    account,
    password,
    captcha_token: captcha?.token || "",
    captcha_answer: captcha?.answer || "",
  }, "登录失败")
  const user = extractUser(data)
  if (!data.token || !user) throw new Error(data.error || data.message || "登录失败")
  setDouyaSession(data.token, user)
  return user
}

export async function douyaRegister(username: string, email: string, password: string, captcha?: LoginCaptcha & { answer: string }) {
  const data = await postAuth("/api/auth/register", {
    username,
    email,
    password,
    captcha_token: captcha?.token || "",
    captcha_answer: captcha?.answer || "",
  }, "注册失败")
  const user = extractUser(data)
  if (!data.token || !user) throw new Error(data.error || data.message || "注册失败")
  setDouyaSession(data.token, user)
  return user
}

/** 直连豆芽后端拉取 /api/auth/me，优先只带豆芽 token，绕开平台令牌干扰。 */
async function fetchMeDirect(token: string): Promise<Response | null> {
  try {
    return await fetch(authUrl("/api/auth/me"), {
      method: "GET",
      headers: { "X-Douya-Token": token, Accept: "application/json" },
      cache: "no-store",
    })
  } catch {
    return null
  }
}

/** 校验当前 token：使用 /api/auth/me 端点，返回最新用户信息并写回缓存 */
export async function douyaMe() {
  const token = getDouyaToken()
  const cached = getDouyaUser()
  if (!token) return null
  try {
    let response = await fetch(authUrl("/api/auth/me"), {
      method: "GET",
      headers: mergeGatewayHeaders(douyaAuthHeaders()),
      cache: "no-store",
    })
    // 网关层 401/403：尝试静默刷新平台令牌后重试一次。
    if (response.status === 401 || response.status === 403) {
      const probe = await response.clone().json().catch(() => ({} as AuthResponse))
      if (isGatewayAuthPayload(probe)) {
        await ensureScopedTokenSilent().catch(() => false)
        response = await fetch(authUrl("/api/auth/me"), {
          method: "GET",
          headers: mergeGatewayHeaders(douyaAuthHeaders()),
          cache: "no-store",
        })
      }
    }
    // 若仍非 200，可能是被平台令牌/网关干扰，再用「只带豆芽 token」的方式直连重试一次。
    if (!response.ok && response.status !== 401) {
      const direct = await fetchMeDirect(token)
      if (direct && direct.ok) response = direct
    }
    if (response.status === 412 || response.status === 403) return cached
    if (response.status === 401) {
      try {
        const j = await response.clone().json()
        const isGateway = j && (j.code !== undefined || typeof j.msg === "string")
        // 网关 401（平台令牌问题）不应让豆芽会话失效，保留缓存即可。
        if (isGateway) return cached
        // 已到达豆芽后端且被判定未登录，说明本地 token 已失效或账号已不存在。
        // 必须清掉旧会话，不能继续让所有控制台页面带着坏 token 请求。
        if (j && j.ok === false && (j.error === "未登录" || j.error === "账号不存在")) {
          clearDouyaSession()
          try { window.dispatchEvent(new CustomEvent("douya:force-logout")) } catch {}
          return null
        }
      } catch {
        return cached
      }
      return cached
    }
    if (!response.ok) return cached
    const data = await readAuthResponse(response, "登录状态校验失败")
    const user = extractUser(data)
    if (!user) return cached
    // 把后端返回的最新用户信息（含最新余额）静默写回缓存，不重复派发事件防止轮询死循环
    setDouyaSession(token, user, { silent: true })
    return user
  } catch {
    return cached
  }
}

export function douyaAuthHeaders(): Record<string, string> {
  const t = getDouyaToken()
  // 豆芽业务登录凭证使用独立请求头，不能放进 Authorization。
  // 正式预览网关会把 Authorization 当成平台令牌校验，导致 TOKEN_INVALID。
  const out: Record<string, string> = t
    ? { "X-Douya-Token": t }
    : {}
  try {
    const gh = vibexAuthHeaders()
    Object.keys(gh).forEach((k) => { out[k] = gh[k] })
  } catch {}
  try {
    if (!out["Authorization"] && !out["authorization"]) {
      const rh = getRhAccessToken()
      if (rh) out["Authorization"] = `Bearer ${rh.replace(/^Bearer\s+/i, "")}`
    }
  } catch {}
  return out
}
