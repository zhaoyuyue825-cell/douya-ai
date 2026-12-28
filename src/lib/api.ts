import { getPocketBaseUrl } from "./pb"
import { douyaAuthHeaders } from "./douyaAuth"
import { ensureScopedTokenSilent } from "./rhLogin"

// 豆芽AI 公共库: 调用后端自定义路由 (console/v1 代理走 __pb)
export type ModelBilling = {
  unit: "call" | "second" | "token" | string
  label?: string
  dimension?: string
  // 分档一口价模型：列表价为起步价，tier_max 为已开放档位最高价
  tiered?: boolean
  tier_max?: number
  // 展示价 = 平台定价（预扣基准）。2026-11-25 结算新规的上游实付核算（补扣/退费）
  // 发生在结算侧，不影响列表展示价；原实付透传标记 omni_actual 已废止，后端不再下发。
}
export type ModelKind = "text" | "image" | "video"
export type ModelSubKind =
  | "chat"
  | "text2img"
  | "img2img"
  | "image-any"
  | "text2video"
  | "image2video"
  | "video-multimodal"
  | "erchun"
  | ""
export type ModelInfo = {
  id: string
  object: "model"
  owned_by: string
  cn_name: string
  kind: ModelKind
  sub_kind?: ModelSubKind
  price: number
  // 语言模型输出单价（元/千token，与 price 同口径；仅 kind=text 下发）
  out_price?: number
  billing?: ModelBilling
}

export type ApiKeyItem = {
  id: string
  user: string
  display_name: string
  key_prefix: string
  status: "enabled" | "disabled"
  total_quota: number
  used_quota: number
  group: string
  group_models?: string[]
  group_discount: number
  ip_whitelist: string
  last_used_at?: string
  rh_key_id?: string
  rh_key_preview?: string
  created: string
  updated: string
}

export type ApiLogItem = {
  id: string
  user: string
  key_id: string
  key_prefix: string
  model: string
  prompt_preview?: string
  cost: number
  job_status: "success" | "failed" | "insufficient_balance" | "quota_exceeded"
  error_message?: string
  result_url?: string
  ip?: string
  duration_ms?: number
  created: string
}

export const pb = () => getPocketBaseUrl()

// 后端返回的成品地址归一：站内相对路径（如 /v1/erchun/content/<令牌>）需经 __pb 代理访问；
// 外部绝对链接（CDN 等）原样返回。
export function assetUrl(u?: string): string {
  if (!u) return ""
  if (u.startsWith("/v1/")) return `${pb()}${u}`
  return u
}

export const DOUYA_AUTH_FORCE_LOGOUT_EVENT = "douya:force-logout"

function buildAuthHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers)
  const ah = douyaAuthHeaders()
  Object.keys(ah).forEach((k) => headers.set(k, ah[k]))
  if (init?.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json")
  return headers
}

function isGatewayAuthResponse(data: any): boolean {
  return Boolean(data && (data.code !== undefined || typeof data.msg === "string"))
}

async function readApiError(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.clone().json()
    const detail = data?.message || data?.error?.message || data?.error || data?.msg
    return typeof detail === "string" && detail ? detail : `${fallback}（HTTP ${response.status}）`
  } catch {
    return `${fallback}（HTTP ${response.status}）`
  }
}

export async function authFetch(url: string, init?: RequestInit): Promise<Response> {
  let resp = await fetch(url, { ...init, headers: buildAuthHeaders(init) })

  if (resp.status === 401 || resp.status === 403) {
    const data = await resp.clone().json().catch(() => ({}))
    if (isGatewayAuthResponse(data)) {
      const recovered = await ensureScopedTokenSilent().catch(() => false)
      if (recovered) resp = await fetch(url, { ...init, headers: buildAuthHeaders(init) })
    }
  }

  if (resp.status === 401) {
    const data = await resp.clone().json().catch(() => ({}))
    // 网关 401 已在上面尝试恢复；其余 401 都来自豆芽业务接口，说明登录 token 已不可用。
    if (!isGatewayAuthResponse(data)) {
      window.dispatchEvent(new CustomEvent(DOUYA_AUTH_FORCE_LOGOUT_EVENT))
    }
  }
  return resp
}

// /v1/... 公开端点 (经 __pb 代理) — 前端文档页拉模型清单用
export async function fetchPublicModels(): Promise<ModelInfo[]> {
  const r = await fetch(`${pb()}/v1/models`)
  if (!r.ok) throw new Error("获取模型列表失败")
  const j = await r.json()
  return (j.data || []) as ModelInfo[]
}

// 后台定价页专用：一次请求同时拿到在售模型 + 全目录英文名→中文名映射（含已下架模型）
export async function fetchPublicModelsFull(): Promise<{ models: ModelInfo[]; cnMap: Record<string, string> }> {
  const r = await fetch(`${pb()}/v1/models`)
  if (!r.ok) throw new Error("获取模型列表失败")
  const j = await r.json()
  return {
    models: (j.data || []) as ModelInfo[],
    cnMap: (j.catalog_cn || {}) as Record<string, string>,
  }
}

// ---- 控制台 keys ----
export async function listKeys(): Promise<ApiKeyItem[]> {
  const r = await authFetch(`${pb()}/api/console/keys`)
  if (!r.ok) throw new Error(await readApiError(r, "获取令牌列表失败"))
  const j = await r.json()
  return j.items || []
}
export async function createKey(body: {
  display_name: string
  total_quota?: number
  group?: string
  group_models?: string[]
  group_discount?: number
  ip_whitelist?: string
}): Promise<{ id: string; api_key: string; rh_key?: string; item: ApiKeyItem; hints?: { reserve_hint?: string; rh_key_warning?: string } }> {
  const r = await authFetch(`${pb()}/api/console/keys`, { method: "POST", body: JSON.stringify(body) })
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j.message || "创建令牌失败")
  }
  return r.json()
}
export async function updateKey(id: string, patch: Partial<ApiKeyItem>): Promise<{ item: ApiKeyItem }> {
  const r = await authFetch(`${pb()}/api/console/keys/${id}`, { method: "PATCH", body: JSON.stringify(patch) })
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j.message || "更新失败")
  }
  return r.json()
}
export async function deleteKey(id: string): Promise<void> {
  const r = await authFetch(`${pb()}/api/console/keys/${id}`, { method: "DELETE" })
  if (!r.ok) throw new Error("删除失败")
}
export async function rotateKey(id: string): Promise<{ api_key: string }> {
  const r = await authFetch(`${pb()}/api/console/keys/${id}/rotate`, { method: "POST" })
  if (!r.ok) throw new Error("轮换失败")
  return r.json()
}
export type RenewKeyResp = {
  ok: boolean
  item: ApiKeyItem
  amount: number
  total_quota: number
  remaining: number
  balance: number
  available_after: number
}
export async function renewKey(id: string, amount: number): Promise<RenewKeyResp> {
  const r = await authFetch(`${pb()}/api/console/keys/${id}/renew`, {
    method: "POST",
    body: JSON.stringify({ amount }),
  })
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j.message || "续费失败")
  }
  return r.json()
}

// ---- 控制台 logs ----
export async function listLogs(q: {
  page?: number
  perPage?: number
  model?: string
  job_status?: string
  key_id?: string
  from?: string
  to?: string
  search?: string
}): Promise<{ items: ApiLogItem[]; page: number; perPage: number; total: number }> {
  const params = new URLSearchParams()
  Object.entries(q).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v))
  })
  const r = await authFetch(`${pb()}/api/console/logs?${params.toString()}`)
  if (!r.ok) throw new Error(await readApiError(r, "获取日志失败"))
  return r.json()
}

// ---- stats ----
export type StatsResp = {
  range_days?: number
  balance: number
  today_calls: number
  today_cost: number
  month_cost: number
  month_calls: number
  month_delta_pct: number
  daily_series: {
    date: string
    count: number
    cost: number
    text_count?: number
    image_count?: number
    video_count?: number
    text_cost?: number
    image_cost?: number
    video_cost?: number
  }[]
  model_distribution: { model: string; count: number; cost: number }[]
  recent_logs: ApiLogItem[]
}
export type StatsRange = { days?: number; start?: string; end?: string }
export async function fetchStats(range?: StatsRange): Promise<StatsResp> {
  const params = new URLSearchParams()
  if (range?.days) params.set("days", String(range.days))
  if (range?.start && range?.end) {
    params.set("start", range.start)
    params.set("end", range.end)
  }
  const qs = params.toString() ? `?${params.toString()}` : ""
  const r = await authFetch(`${pb()}/api/console/stats${qs}`)
  if (!r.ok) throw new Error(await readApiError(r, "获取统计失败"))
  return r.json()
}

// ---- wallet (复用已有) ----
export type WalletSummary = {
  balance: number
  total_charge: number
  gross_consume: number
  refund_total: number
  total_consume: number
  month_charge: number
  month_gross_consume: number
  month_refund: number
  month_consume: number
  month_count: number
}
export async function fetchWallet(): Promise<WalletSummary> {
  const r = await authFetch(`${pb()}/api/wallet/summary`)
  if (!r.ok) throw new Error(await readApiError(r, "获取钱包失败"))
  return r.json()
}
export async function chargeWallet(_amount: number): Promise<{ balance: number }> {
  throw new Error("请通过充值申请或在线支付充值")
}
export async function listTransactions(page = 1, perPage = 20, type?: string) {
  const params = new URLSearchParams({ page: String(page), perPage: String(perPage) })
  if (type) params.set("type", type)
  const r = await authFetch(`${pb()}/api/wallet/transactions?${params.toString()}`)
  if (!r.ok) throw new Error(await readApiError(r, "获取流水失败"))
  return r.json()
}

export const MODEL_CN: Record<string, string> = {
  "grok-image-text-to-image-channel-low-price": "Grok 全能生图",
  "grok-image-image-to-image-channel-low-price": "全能图生图",
  "xai-grok-imagine-text-to-video-channel-low-price-v1-5": "全能视频 v1.5 文生",
  "xai-grok-imagine-image-to-video-channel-low-price-v1-5": "全能视频 v1.5 图生",
  "nano-banana2": "Banana2",
  "nano-banana2-text-to-image-channel-low-price": "Banana2",
  "nano-banana-pro": "BananaPro 官方版",
  "nano-banana-pro-text-to-image-channel-low-price": "BananaPro 官方版",
  "gpt-image-2": "全能图片 G-2 官方版",
  "gpt-image-2-0-text-to-image-channel-low-price": "GPT-2.0 低价版",
  "gpt-image-2-text-to-image-channel-low-price": "GPT-2.0 低价版",
  "seedance-2": "Seedance2.0 文生视频",
  "happyhorse-1-0-text-to-video": "快乐马文生视频",
  "nano-banana2-gemini31flash-image-to-image-channel-low-price": "全能图片V2-图生图-低价渠道版",
  "nano-banana-pro-edit-channel-low-price": "全能图片PRO-图生图-低价渠道版",
  "seedance-2-0-mini-text-to-video": "seedance2.0-Mini/文生视频",
  "seedance-2-0-mini-image-to-video": "seedance2.0-Mini/图生视频",
  "seedance-2-0-mini-multimodal-video": "seedance2.0-Mini/多模态视频",
  "seedance2-0-fast-text-to-video": "Seedance2.0-Fast/文生视频",
  "gpt-image-2-image-to-image-official-stable": "全能图片G-2-图生图-官方稳定版",
  "google-veo3-1-lite-text-to-video-channel-low-price": "全能视频V3.1-lite-文生视频-低价渠道版",
  "google-veo3-1-lite-image-to-video-channel-low-price": "全能视频V3.1-lite-图生视频-低价渠道版",
  "nano-banana-pro-text-to-image-ultra-official-stable": "全能图片PRO-文生图Ultra-官方稳定版",
  "nano-banana-pro-edit-ultra-official-stable": "全能图片PRO-图生图Ultra-官方稳定版",
  "runwayml-gen4-turbo-image-to-video-channel-low-price": "全能视频R/gen4-turbo/图生视频-低价渠道版",
  "sora-2-image-to-video-asyn-channel-low-price": "全能视频S-图生视频（异步）-低价渠道版",
  "google-veo3-1-pro-image-to-video-channel-low-price": "全能视频V3.1-pro-图生视频-低价渠道版",
  "google-veo3-1-pro-text-to-video-channel-low-price": "全能视频V3.1-pro-文生视频-低价渠道版",
  "sora-2-image-to-video-channel-low-price": "全能视频S-图生视频-低价渠道版",
  "gpt-image-2-0-edit-channel-low-price": "全能图片G-2.0-图生图-低价渠道版",
  "gemini-omni-flash-video-edit-channel-low-price": "全能视频 Omni Flash 视频编辑-低价渠道版",
  "bytedance-jimeng-4-6-text-to-image": "即梦图片 4.6 文生图",
  "bytedance-jimeng-4-6-image-to-image": "即梦图片 4.6 图生图",
  "hailuo-02-fast": "海螺-02-fast",
  "volc-subtitle-erase-video-standard-version": "火山字幕擦除-视频字幕擦除（标准版）",
  "volc-subtitle-erase-video-refined-version": "火山字幕擦除-视频字幕擦除（精细化版）",
  "gemini-omni-flash-text-to-video-channel-low-price": "全能视频 Omni Flash 文生视频-低价渠道版",
  "gemini-omni-flash-image-to-video-channel-low-price": "全能视频 Omni Flash 图生视频-低价渠道版",
  "seedream-v4-text-to-image": "seedream-v4-文生图",
  "seedream-v4-image-to-image": "seedream-v4-图生图",
  "seedream-v4-5-text-to-image": "seedream-v4.5-文生图",
  "seedream-v4-5-image-to-image": "seedream-v4.5-图生图",
  "hailuo-2-3-fast-image-to-video": "海螺-2.3-fast-图生视频",
  "kling-v2-6-std-motion-control": "kling-v2.6-std-动作控制",
  "kling-lip-sync-lip-sync-video": "可灵对口型-视频生成",
  "kling-v2-ai-avatar-standard-image-audio-to-video": "Kling V2 Std 数字人口播视频",
  "kling-v3-0-std-text-to-video": "可灵文生视频3.0-std",
  "wan-2-7-reference-to-video": "万相2.7-参考生视频",
  "wan-2-6-image-to-video-flash": "万相2.6-图生视频Flash",
  "wan-2-6-reference-to-video-flash": "万相2.6-参考生视频Flash",
  "wan-2-5-preview-text-to-image": "万相2.5 Preview 文生图",
  "vidu-start-end-to-video-q2-turbo": "Vidu-首尾帧生视频-q2-turbo",
  "vidu-image-to-video-q2-turbo": "Vidu-图生视频-q2-turbo",
  "cl-opus-5-5": "Claude Opus 5.5（全能渠道）",
  "gt-6-sol": "GT-6 Sol（全能渠道）",
  "deepseek-v4.1-flash": "DeepSeek V4.1 Flash（全能渠道）",
  "dsx-v41-flash": "DeepSeek V4.1 Flash（1a2 直连）",
  "doubao-seed-2-0-pro": "Doubao Seed 2.0 Pro（全能渠道）",
  "mu-video": "MU Video 全能视频（导演模式）",
  "minimax-h3": "MiniMax H3 全能视频（2K·原生音频）",
  // 全能直连渠道全量模型（2026-11-18 补齐）：此前 omni 系不在映射表内，
  // 概览模型分布显示英文 slug、令令牌页按模型筛选也列不出来。名称与后端目录一致。
  "omni-tt-image-2": "SD5 极速生图",
  "omni-tt-image-2-5": "SD5 Pro 生图",
  "omni-nanobanana-pro": "纳米香蕉 2.1",
  "omni-gtimg25-sunburst": "G-2.5 Sunburst 高端生图",
  "omni-gtimg26-sunburst": "G-2.6 Sunburst 高端生图",
  "omni-gtimg26-flare": "G-2.6 Flare 快速生图",
  "ag-gtimg26-sunburst": "G-2.6 Sunburst 高端生图（专属渠道）",
  "ag-gtimg26-flare": "G-2.6 Flare 快速生图（专属渠道）",
  "omni-gm31-flash": "GM 3.1 Flash 香蕉生图",
  "omni-gm3-pro": "GM 3 Pro 香蕉高清生图",
  "omni-seedance20-full": "Seedance 2.0 官方版",
  "omni-seedance20-lmv": "Seedance 2.0 官方直连 LMV 渠道",
  "omni-seedance20-tpr": "Seedance 2.0 官方直连 TPR 渠道",
  "omni-sd20-manju": "Seedance 2.0 漫剧专用",
  "omni-sd20-manju-sp": "Seedance 2.0 漫剧特价 视频",
  "omni-sd20-special": "Seedance 2.0 特价按次 视频",
  "omni-sd20-9tu": "Seedance 2.0 · 九图特价",
  "omni-sd25-full": "Seedance 2.5 官方直连 视频",
  "omni-sd25-manju": "Seedance 2.5 特价按次 视频（30秒）",
  "omni-veo31-manju": "Veo 3.1 漫剧专用",
  "omni-veo4-manju": "Veo 4 Omni 漫剧专用",
  "omni-grok-manju": "Grok 漫剧专用",
  "omni-wan27-video": "万相 2.7 视频"
}
