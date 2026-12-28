import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { getPocketBaseUrl } from "@/lib/pb"
import type { CustomModel } from "@/components/admin/CustomModelsTab"

const STORAGE_KEY = "admin_pwd"

export type AdminStats = {
  totalUsers: number
  totalBalance: number
  totalCharge: number
  totalConsume: number
  pendingCharge: number
  totalKeys: number
  totalLogs: number
  todayCalls: number
  // 滞留任务告警：定时对账重试窗口（60 次）耗尽仍未出结果的视频任务，预扣款悬着。
  // 统计由后端只读返回；清理走 sweepStuckJobs（与后端历史任务清理同口径，退款+关单）。
  stuckJobs?: {
    count: number
    reserved: number
    sample: { task: string; model: string; retry: number; created: string }[]
  }
}

export type AdminUser = {
  id: string
  user: string
  username?: string
  useremail?: string
  balance: number
  total_charge: number
  total_consume: number
  created: string
}

export type AdminPayment = {
  id: string
  user: string
  username?: string
  useremail?: string
  amount: number
  method: string
  transaction_no: string
  contact?: string
  remark: string
  review_note?: string
  status: "pending" | "approved" | "rejected"
  created: string
}

export type AdminTransaction = {
  id: string
  user: string
  username?: string
  useremail?: string
  type: "charge" | "consume" | "refund"
  amount: number
  model_slug: string
  remark: string
  result_url: string
  created: string
}

export type AdminKey = {
  id: string
  user: string
  username?: string
  useremail?: string
  display_name: string
  key_prefix: string
  status: "enabled" | "disabled"
  total_quota: number
  used_quota: number
  group: string
  last_used_at: string
  created: string
}

export type AdminLog = {
  id: string
  user: string
  username?: string
  useremail?: string
  key_prefix: string
  model: string
  prompt_preview?: string
  cost: number
  job_status: string
  error_message?: string
  ip?: string
  duration_ms?: number
  created: string
}

export type AdminSettingItem = {
  key: string
  label: string
  description: string
  group: string
  secret: boolean
  kind: "text" | "bool" | string
  placeholder?: string
  source: "db" | "env" | "default" | string
  has_value: boolean
  value: string
  preview?: string
  default_value?: string
}

// GT 生图渠道（apigoto）账户状态；后端 /api/admin/channel-status 透传，不含密钥内容。
export type ChannelStatus = {
  configured: boolean
  alive: boolean
  is_active?: boolean
  mode?: string
  unit?: string
  remaining?: number | null
  weekly_used?: number | null
  weekly_limit?: number | null
  window_sec?: number | null
  expires_at?: string
  plan_name?: string
  error?: string
  models_total?: number
  // 文本渠道（1a2 聚合，NEWAPI_TEXT_KEY）独立探活结果，与生图渠道分属不同令牌/分组
  text?: ChannelStatus
  // lec- 系列（lecapi 站点，NovaAPI 协议）渠道探活结果；lg- 系列已下架，其探活已移除
  lec?: ChannelStatus
  // Genvi 站点（gv- 系列）与 HY 幻境站点（hy- 系列 HappyWan，NovaAPI 同族协议）渠道探活结果（2026年12月后台补卡）
  genvi?: ChannelStatus
  hy?: ChannelStatus
  // A创作站点（fc- 系列 HappyWan，2026年12月接入）渠道探活结果；remaining 为该站点账户积分余额
  fc?: ChannelStatus
  // 慧心站点（hx- 系列 Seedance 2.6 冲量版，2026年12月20日接入）渠道探活结果；remaining 为该站点账户积分余额
  hx?: ChannelStatus
  // YF 全能渠道（omni- 系货号与阿里云超分，2026-12-18 起全站共用钥匙）探活结果；YF 不公开余额，remaining 恒为空
  omni?: ChannelStatus
}

export type PricingOverride = {
  id: string
  slug: string
  kind: string
  billing_unit: string
  cn_name: string
  enabled: boolean
  pricing_mode: "fixed" | "auto" | string
  sell_price: number
  sell_per_sec: number
  text_in: number
  text_out: number
  min_charge: number
  note: string
  updated: string
  // 成功率同步（未同步过时 success_rate=null、total_count=0，前端显示「暂无数据」）
  success_rate?: number | null
  success_count?: number
  total_count?: number
  rate_source?: string
  rate_synced_at?: string
}

// 滞留清理记录：由清理退款流水派生，后端 /api/admin/sweep-records 只读返回。
export type SweepRecord = {
  id: string
  user: string
  username: string
  amount: number
  model_slug: string
  job_id: string
  created: string
}

export type TabKey = "overview" | "users" | "payments" | "transactions" | "logs" | "loginlogs" | "keys" | "licenses" | "rhpool" | "pricing" | "custommodels" | "settings"

function getPwd(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || ""
  } catch {
    return ""
  }
}

async function adminFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const pwd = getPwd()
  const separator = path.includes("?") ? "&" : "?"
  const livePath = `${path}${separator}_fresh=${new Date().getTime()}`
  const res = await fetch(`${getPocketBaseUrl()}${livePath}`, {
    ...opts,
    cache: "no-store",
    headers: {
      "x-admin-password": pwd,
      "Content-Type": "application/json",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
      ...(opts.headers || {}),
    },
  })
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`
    try {
      const j = await res.json()
      if (j?.message || j?.error) msg = j.message || j.error
    } catch {
      /* ignore */
    }
    throw new Error(msg)
  }
  return res.json()
}

export function useAdmin() {
  const [pwd, setPwd] = useState<string>(() => getPwd())
  const [activeTab, setActiveTab] = useState<TabKey>("overview")
  const [loginErr, setLoginErr] = useState<string>("")
  const [loggingIn, setLoggingIn] = useState(false)

  const [stats, setStats] = useState<AdminStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(false)

  // users
  const [userQuery, setUserQuery] = useState("")
  const [userPage, setUserPage] = useState(1)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [usersTotal, setUsersTotal] = useState(0)
  const [usersLoading, setUsersLoading] = useState(false)

  // payments
  const [payStatus, setPayStatus] = useState<"pending" | "approved" | "rejected" | "all">("pending")
  const [payPage, setPayPage] = useState(1)
  const [payments, setPayments] = useState<AdminPayment[]>([])
  const [paymentsTotal, setPaymentsTotal] = useState(0)
  const [paymentsLoading, setPaymentsLoading] = useState(false)

  // transactions
  const [txUser, setTxUser] = useState("")
  const [txPage, setTxPage] = useState(1)
  const [transactions, setTransactions] = useState<AdminTransaction[]>([])
  const [txTotal, setTxTotal] = useState(0)
  const [txLoading, setTxLoading] = useState(false)

  // 滞留清理记录（概览页展示最近若干条）
  const [sweepRecords, setSweepRecords] = useState<SweepRecord[]>([])
  const [sweepTotal, setSweepTotal] = useState(0)
  const [sweepRefundTotal, setSweepRefundTotal] = useState(0)

  // keys
  const [keysPage, setKeysPage] = useState(1)
  const [keys, setKeys] = useState<AdminKey[]>([])
  const [keysTotal, setKeysTotal] = useState(0)
  const [keysLoading, setKeysLoading] = useState(false)

  // API 调用日志
  const [logsPage, setLogsPage] = useState(1)
  const [adminLogs, setAdminLogs] = useState<AdminLog[]>([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsLoading, setLogsLoading] = useState(false)
  const [loginLogs, setLoginLogs] = useState<AdminLoginLog[]>([])
  const [loginLogsTotal, setLoginLogsTotal] = useState(0)
  const [loginLogsLoading, setLoginLogsLoading] = useState(false)
  const [loginLogsPage, setLoginLogsPage] = useState(1)
  const [loginLogsOnlyFailed, setLoginLogsOnlyFailed] = useState(false)
  const [loginLogsRole, setLoginLogsRole] = useState("")

  // rh key pool
  const [rhPoolPage, setRhPoolPage] = useState(1)
  const [rhPoolStatus, setRhPoolStatus] = useState<"all" | "free" | "assigned" | "disabled" | "reclaim">("all")
  const [rhPool, setRhPool] = useState<Array<{ id: string; key_prefix: string; status: "free" | "assigned" | "disabled" | string; status_label?: string; assigned_to?: string; assigned_user?: string; assigned_at?: string; remark?: string; note?: string; created?: string }>>([])
  const [rhPoolTotal, setRhPoolTotal] = useState(0)
  const [rhPoolFree, setRhPoolFree] = useState(0)
  const [rhPoolAssigned, setRhPoolAssigned] = useState(0)
  const [rhPoolDisabled, setRhPoolDisabled] = useState(0)
  const [rhPoolReclaim, setRhPoolReclaim] = useState(0)
  const [rhPoolLoading, setRhPoolLoading] = useState(false)

  // system settings
  const [settings, setSettings] = useState<AdminSettingItem[]>([])
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [channelStatus, setChannelStatus] = useState<ChannelStatus | null>(null)
  const [channelLoading, setChannelLoading] = useState(false)

  // model pricing
  const [pricingOverrides, setPricingOverrides] = useState<PricingOverride[]>([])
  const [pricingLoading, setPricingLoading] = useState(false)
  const [rateSyncing, setRateSyncing] = useState(false)

  const PAGE_SIZE = 20

  const login = useCallback(async (account: string, password: string, captchaAnswer = "", captchaToken = "") => {
    setLoginErr("")
    setLoggingIn(true)
    try {
      const res = await fetch(`${getPocketBaseUrl()}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, password, captcha_answer: captchaAnswer, captcha_token: captchaToken }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) throw new Error(data?.message || data?.error || "账号或密码错误")
      try {
        localStorage.setItem(STORAGE_KEY, password)
      } catch {
        /* ignore */
      }
      setPwd(password)
      toast.success("登录成功")
    } catch (e: any) {
      setLoginErr(e?.message || "登录失败")
    } finally {
      setLoggingIn(false)
    }
  }, [])

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
    setPwd("")
    setActiveTab("overview")
    setStats(null)
    setUsers([])
    setPayments([])
    setTransactions([])
    setKeys([])
  }, [])

  const loadStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      const d = await adminFetch<AdminStats>("/api/admin/stats")
      setStats(d)
    } catch (e: any) {
      toast.error(e?.message || "加载概览失败")
    } finally {
      setStatsLoading(false)
    }
  }, [pwd])

  const loadSweepRecords = useCallback(async () => {
    try {
      const d = await adminFetch<{ ok: boolean; items: SweepRecord[]; total: number; refund_total: number }>(
        "/api/admin/sweep-records?limit=20",
      )
      setSweepRecords(d.items || [])
      setSweepTotal(d.total || 0)
      setSweepRefundTotal(d.refund_total || 0)
    } catch {
      // 静默：清理记录是概览页辅助信息，加载失败不打扰
    }
  }, [pwd])

  const sweepStuckJobs = useCallback(async (): Promise<{ swept: number; refund_total: number }> => {
    const d = await adminFetch<{ ok: boolean; swept: number; refund_total: number }>(
      "/api/admin/video-reconcile/zombie-sweep?apply=1&min_retry=60",
      { method: "POST" },
    )
    // 清理成功后刷新记录列表，让概览页「滞留清理记录」立即出现本次条目
    loadSweepRecords()
    return { swept: d.swept || 0, refund_total: d.refund_total || 0 }
  }, [pwd, loadSweepRecords])

  const loadUsers = useCallback(async () => {
    setUsersLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("limit", String(PAGE_SIZE))
      params.set("offset", String((userPage - 1) * PAGE_SIZE))
      if (userQuery.trim()) params.set("q", userQuery.trim())
      const d = await adminFetch<{ ok: boolean; items: AdminUser[]; total: number }>(
        `/api/admin/users?${params.toString()}`,
      )
      setUsers(d.items || [])
      setUsersTotal(d.total || 0)
    } catch (e: any) {
      toast.error(e?.message || "加载用户失败")
    } finally {
      setUsersLoading(false)
    }
  }, [pwd, userPage, userQuery])

  const loadPayments = useCallback(async () => {
    setPaymentsLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("status", payStatus)
      params.set("limit", String(PAGE_SIZE))
      params.set("offset", String((payPage - 1) * PAGE_SIZE))
      const d = await adminFetch<{ ok: boolean; items: AdminPayment[]; total: number }>(
        `/api/admin/payments?${params.toString()}`,
      )
      setPayments(d.items || [])
      setPaymentsTotal(d.total || 0)
    } catch (e: any) {
      toast.error(e?.message || "加载充值记录失败")
    } finally {
      setPaymentsLoading(false)
    }
  }, [pwd, payStatus, payPage])

  const loadTransactions = useCallback(async () => {
    setTxLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("limit", String(PAGE_SIZE))
      params.set("offset", String((txPage - 1) * PAGE_SIZE))
      if (txUser.trim()) params.set("user", txUser.trim())
      const d = await adminFetch<{ ok: boolean; items: AdminTransaction[]; total: number }>(
        `/api/admin/transactions?${params.toString()}`,
      )
      setTransactions(d.items || [])
      setTxTotal(d.total || 0)
    } catch (e: any) {
      toast.error(e?.message || "加载流水失败")
    } finally {
      setTxLoading(false)
    }
  }, [pwd, txPage, txUser])

  const loadKeys = useCallback(async () => {
    setKeysLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("limit", String(PAGE_SIZE))
      params.set("offset", String((keysPage - 1) * PAGE_SIZE))
      const d = await adminFetch<{ ok: boolean; items: AdminKey[]; total: number }>(
        `/api/admin/keys?${params.toString()}`,
      )
      setKeys(d.items || [])
      setKeysTotal(d.total || 0)
    } catch (e: any) {
      toast.error(e?.message || "加载密钥失败")
    } finally {
      setKeysLoading(false)
    }
  }, [pwd, keysPage])

  const loadAdminLogs = useCallback(async () => {
    setLogsLoading(true)
    try {
      const params = new URLSearchParams({ page: String(logsPage), perPage: String(PAGE_SIZE) })
      const d = await adminFetch<{ ok: boolean; items: AdminLog[]; total: number }>(`/api/admin/logs?${params.toString()}`)
      setAdminLogs(d.items || [])
      setLogsTotal(d.total || 0)
    } catch (e: any) {
      toast.error(e?.message || "加载调用日志失败")
    } finally {
      setLogsLoading(false)
    }
  }, [pwd, logsPage])

  const loadLoginLogs = useCallback(async () => {
    setLoginLogsLoading(true)
    try {
      const params = new URLSearchParams({ page: String(loginLogsPage), per_page: String(PAGE_SIZE) })
      if (loginLogsOnlyFailed) params.set("failed", "1")
      if (loginLogsRole) params.set("role", loginLogsRole)
      const d = await adminFetch<{ ok: boolean; items: AdminLoginLog[]; total: number }>(`/api/admin/login-logs?${params.toString()}`)
      setLoginLogs(d.items || [])
      setLoginLogsTotal(d.total || 0)
    } catch (e: any) {
      toast.error(e?.message || "加载登录日志失败")
    } finally {
      setLoginLogsLoading(false)
    }
  }, [pwd, loginLogsPage, loginLogsOnlyFailed, loginLogsRole])

  const clearLoginLogs = useCallback(async () => {
    try {
      await adminFetch("/api/admin/login-logs/clear", { method: "POST" })
      toast.success("登录日志已清空")
      setLoginLogsPage(1)
      await loadLoginLogs()
    } catch (e: any) {
      toast.error(e?.message || "清空登录日志失败")
    }
  }, [loadLoginLogs])

  const loadRhPool = useCallback(async () => {
    setRhPoolLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("page", String(rhPoolPage))
      params.set("perPage", String(PAGE_SIZE))
      if (rhPoolStatus !== "all") params.set("status", rhPoolStatus)
      const d = await adminFetch<{
        ok: boolean; items: Array<{ id: string; key_prefix: string; status: "free" | "assigned" | "disabled" | string; status_label?: string; assigned_to?: string; assigned_user?: string; assigned_at?: string; remark?: string; note?: string; created?: string }>;
        total: number; free: number; assigned: number; disabled?: number; reclaim?: number;
      }>(`/api/admin/rh-keys?${params.toString()}`)
      setRhPool(d.items || [])
      setRhPoolTotal(d.total || 0)
      setRhPoolFree(d.free || 0)
      setRhPoolAssigned(d.assigned || 0)
      setRhPoolDisabled(d.disabled || 0)
      setRhPoolReclaim(d.reclaim || 0)
    } catch (e: any) {
      toast.error(e?.message || "加载 RH 密钥池失败")
    } finally {
      setRhPoolLoading(false)
    }
  }, [pwd, rhPoolPage, rhPoolStatus])

  const importRhKeys = useCallback(async (keys: string, upstream?: string, remark?: string) => {
    const d = await adminFetch<{ ok: boolean; added: number; skipped: number; free: number; assigned: number }>("/api/admin/rh-keys/import", {
      method: "POST",
      body: JSON.stringify({ keys, upstream: upstream || undefined, remark: remark || upstream || undefined }),
    })
    toast.success(`导入成功：新增 ${d.added} 个，跳过重复 ${d.skipped} 个`)
    loadRhPool()
    return d
  }, [loadRhPool])

  const releaseRhKey = useCallback(async (id: string, force = false) => {
    await adminFetch<{ ok: boolean }>(`/api/admin/rh-keys/${id}/release`, {
      method: "POST",
      body: JSON.stringify({ force }),
    })
    toast.success("已释放回池")
    loadRhPool()
  }, [loadRhPool])

  // 按会员账号查名下通道（用户名 / 邮箱 / ID）
  const lookupUserRhKeys = useCallback(async (keyword: string) => {
    const d = await adminFetch<{
      ok: boolean
      user: { id: string; username: string; email: string }
      count: number
      items: Array<{ id: string; key_prefix: string; assigned_at?: string; remark?: string; inflight?: number }>
    }>(`/api/admin/rh-keys/by-user?${new URLSearchParams({ user: keyword }).toString()}`)
    return d
  }, [])

  // 给会员账号直接加绑一把空闲通道
  const grantRhKey = useCallback(async (user: string, note?: string) => {
    const d = await adminFetch<{ ok: boolean; id: string; key_prefix: string; assigned_user: string }>("/api/admin/rh-keys/grant", {
      method: "POST",
      body: JSON.stringify({ user, note: note || "管理员手动绑定" }),
    })
    toast.success(`已为 ${d.assigned_user} 加绑通道 ${d.key_prefix}`)
    loadRhPool()
    return d
  }, [loadRhPool])

  // 把一把指定的空闲通道定向绑定给会员（用户名 / 邮箱 / ID 皆可）
  const assignRhKey = useCallback(async (id: string, user: string, note?: string) => {
    const d = await adminFetch<{ ok: boolean; id: string; key_prefix: string; assigned_user: string }>(`/api/admin/rh-keys/${id}/assign`, {
      method: "POST",
      body: JSON.stringify({ user, note: note || "管理员定向绑定" }),
    })
    toast.success(`通道 ${d.key_prefix} 已绑定给 ${d.assigned_user}`)
    loadRhPool()
    return d
  }, [loadRhPool])

  // 录入一把站外 Key 并直接绑定给会员（不占用/不依赖空闲池）
  const grantExternalRhKey = useCallback(async (user: string, keyValue: string, note?: string) => {
    const d = await adminFetch<{ ok: boolean; id: string; key_prefix: string; assigned_user: string; created: boolean }>("/api/admin/rh-keys/grant-external", {
      method: "POST",
      body: JSON.stringify({ user, key: keyValue, note: note || "管理员录入站外 Key" }),
    })
    toast.success(d.created ? `已录入新通道 ${d.key_prefix} 并绑定给 ${d.assigned_user}` : `该 Key 已在池中，已重新绑定给 ${d.assigned_user}`)
    loadRhPool()
    return d
  }, [loadRhPool])

  const deleteRhKey = useCallback(async (id: string) => {
    await adminFetch<{ ok: boolean }>(`/api/admin/rh-keys/${id}`, { method: "DELETE" })
    toast.success("已删除")
    loadRhPool()
  }, [loadRhPool])

  const disableRhKey = useCallback(async (id: string) => {
    await adminFetch<{ ok: boolean }>(`/api/admin/rh-keys/${id}/disable`, { method: "POST" })
    toast.success("已禁用")
    loadRhPool()
  }, [loadRhPool])

  const enableRhKey = useCallback(async (id: string) => {
    await adminFetch<{ ok: boolean }>(`/api/admin/rh-keys/${id}/enable`, { method: "POST" })
    toast.success("已启用为空闲")
    loadRhPool()
  }, [loadRhPool])

  // 一键把「余额不足自动退回」的通道绑回原会员（服务端从退回备注解析原主人）
  const rebindRhKeyOriginal = useCallback(async (id: string) => {
    const d = await adminFetch<{ ok: boolean; key_prefix: string; assigned_user: string }>(
      `/api/admin/rh-keys/${id}/rebind-original`,
      { method: "POST" },
    )
    toast.success(`通道 ${d.key_prefix} 已绑回原会员 ${d.assigned_user}`)
    loadRhPool()
    return d
  }, [loadRhPool])

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true)
    try {
      const d = await adminFetch<{ ok: boolean; items: AdminSettingItem[] }>("/api/admin/settings")
      setSettings(d.items || [])
    } catch (e: any) {
      toast.error(e?.message || "加载系统设置失败")
    } finally {
      setSettingsLoading(false)
    }
  }, [pwd])

  const loadChannelStatus = useCallback(async () => {
    setChannelLoading(true)
    try {
      const d = await adminFetch<{ ok: boolean } & ChannelStatus>("/api/admin/channel-status", {
        method: "GET",
      })
      setChannelStatus(d)
    } catch (e: any) {
      setChannelStatus({ configured: false, alive: false, error: e?.message || "渠道状态查询失败" })
    } finally {
      setChannelLoading(false)
    }
  }, [pwd])

  const saveSettings = useCallback(async (payload: { values: Record<string, string>; clear: string[] }) => {
    const d = await adminFetch<{ ok: boolean; updated?: string[]; cleared?: string[] }>("/api/admin/settings", {
      method: "POST",
      body: JSON.stringify(payload),
    })
    // 若改了管理员密码，同步本地登录态
    const newAdminPwd = payload.values?.ADMIN_PASSWORD
    if (newAdminPwd && newAdminPwd.length >= 6) {
      try {
        localStorage.setItem(STORAGE_KEY, newAdminPwd)
      } catch {
        /* ignore */
      }
      setPwd(newAdminPwd)
    }
    const n = (d.updated?.length || 0) + (d.cleared?.length || 0)
    toast.success(n > 0 ? `已保存 ${n} 项设置` : "设置已更新")
    await loadSettings()
    return d
  }, [loadSettings])

  // ===== 自定义模型（管理后台「模型管理」：站长填调用信息即时上架，后端 custom_models 表）=====
  const [customModels, setCustomModels] = useState<CustomModel[]>([])
  const [customModelsLoading, setCustomModelsLoading] = useState(false)

  const loadCustomModels = useCallback(async () => {
    setCustomModelsLoading(true)
    try {
      const d = await adminFetch<{ ok: boolean; items: CustomModel[] }>("/api/admin/custom-models")
      setCustomModels(d.items || [])
    } catch (e: any) {
      toast.error(e?.message || "加载自定义模型失败")
    } finally {
      setCustomModelsLoading(false)
    }
  }, [pwd])

  const saveCustomModel = useCallback(
    async (payload: Record<string, unknown>) => {
      const d = await adminFetch<{ ok: boolean; message?: string }>("/api/admin/custom-models/upsert", {
        method: "POST",
        body: JSON.stringify(payload),
      })
      toast.success(d.message || "已保存")
      await loadCustomModels()
      return d
    },
    [loadCustomModels],
  )

  const toggleCustomModel = useCallback(
    async (id: string, enabled: boolean) => {
      await adminFetch("/api/admin/custom-models/toggle", {
        method: "POST",
        body: JSON.stringify({ id, enabled }),
      })
      toast.success(enabled ? "已上架" : "已停用")
      await loadCustomModels()
    },
    [loadCustomModels],
  )

  const deleteCustomModel = useCallback(
    async (id: string) => {
      await adminFetch("/api/admin/custom-models/delete", {
        method: "POST",
        body: JSON.stringify({ id }),
      })
      toast.success("已删除")
      await loadCustomModels()
    },
    [loadCustomModels],
  )

  const loadPricing = useCallback(async () => {
    setPricingLoading(true)
    try {
      const d = await adminFetch<{ ok: boolean; items: PricingOverride[] }>("/api/admin/pricing")
      setPricingOverrides(d.items || [])
    } catch (e: any) {
      toast.error(e?.message || "加载模型定价失败")
    } finally {
      setPricingLoading(false)
    }
  }, [pwd])

  const savePricing = useCallback(
    async (payload: {
      slug: string
      kind?: string
      unit?: string
      cn_name?: string
      enabled: boolean
      pricing_mode: "fixed" | "auto"
      sell_price?: number
      sell_per_sec?: number
      text_in?: number
      text_out?: number
      min_charge?: number
    }) => {
      await adminFetch<{ ok: boolean }>("/api/admin/pricing/upsert", {
        method: "POST",
        body: JSON.stringify(payload),
      })
      toast.success("定价已保存")
      await loadPricing()
    },
    [loadPricing],
  )

  const resetPricing = useCallback(
    async (slug: string) => {
      await adminFetch<{ ok: boolean }>("/api/admin/pricing/reset", {
        method: "POST",
        body: JSON.stringify({ slug }),
      })
      toast.success("已恢复系统默认定价")
      await loadPricing()
    },
    [loadPricing],
  )

  // 成功率同步：上游渠道暂无成功率接口时后端自动回退本地统计，返回来源与样本汇总
  const syncPricingRates = useCallback(async () => {
    setRateSyncing(true)
    try {
      const d = await adminFetch<{
        ok: boolean
        synced: number
        upstream_supported: boolean
        summary?: { with_data?: number; no_data?: number }
      }>("/api/admin/pricing/sync-success-rate", { method: "POST", body: JSON.stringify({}) })
      await loadPricing()
      return d
    } finally {
      setRateSyncing(false)
    }
  }, [adminFetch, loadPricing])

  // tab changes trigger load
  useEffect(() => {
    if (!pwd) return
    if (activeTab === "overview") { loadStats(); loadSweepRecords() }
    if (activeTab === "pricing") loadPricing()
    if (activeTab === "users") loadUsers()
    if (activeTab === "payments") loadPayments()
    if (activeTab === "transactions") loadTransactions()
    if (activeTab === "logs") loadAdminLogs()
    if (activeTab === "loginlogs") loadLoginLogs()
    if (activeTab === "keys") loadKeys()
    if (activeTab === "rhpool") loadRhPool()
    if (activeTab === "settings") { loadSettings(); loadRhPool(); loadChannelStatus() }
    if (activeTab === "custommodels") loadCustomModels()
  }, [pwd, activeTab, loadStats, loadSweepRecords, loadUsers, loadPayments, loadTransactions, loadAdminLogs, loadLoginLogs, loadKeys, loadRhPool, loadSettings, loadChannelStatus, loadCustomModels])

  useEffect(() => {
    if (!pwd) return
    const refreshActive = () => {
      if (activeTab === "overview") loadStats()
      if (activeTab === "users") loadUsers()
      if (activeTab === "payments") loadPayments()
      if (activeTab === "transactions") loadTransactions()
      if (activeTab === "logs") loadAdminLogs()
      if (activeTab === "loginlogs") loadLoginLogs()
      if (activeTab === "keys") loadKeys()
    }
    const onVisibility = () => { if (document.visibilityState === "visible") refreshActive() }
    window.addEventListener("focus", refreshActive)
    document.addEventListener("visibilitychange", onVisibility)
    const timer = window.setInterval(refreshActive, 10000)
    return () => {
      window.removeEventListener("focus", refreshActive)
      document.removeEventListener("visibilitychange", onVisibility)
      window.clearInterval(timer)
    }
  }, [pwd, activeTab, loadStats, loadUsers, loadPayments, loadTransactions, loadAdminLogs, loadLoginLogs, loadKeys])

  // reset page when filter changes
  useEffect(() => {
    setUserPage(1)
  }, [userQuery])
  useEffect(() => {
    setPayPage(1)
  }, [payStatus])
  useEffect(() => {
    setTxPage(1)
  }, [txUser])
  useEffect(() => {
    setRhPoolPage(1)
  }, [rhPoolStatus])

  const adjustBalance = useCallback(
    async (user: string, delta: number, reason: string) => {
      await adminFetch<{ ok: boolean; new_balance: number }>("/api/admin/users/adjust", {
        method: "POST",
        body: JSON.stringify({ user, delta, reason }),
      })
      toast.success("余额已更新")
      await Promise.all([loadUsers(), loadStats(), loadTransactions()])
    },
    [loadUsers, loadStats, loadTransactions],
  )

  const clearBalance = useCallback(
    async (user: string) => {
      await adminFetch<{ ok: boolean }>("/api/admin/users/clear", {
        method: "POST",
        body: JSON.stringify({ user }),
      })
      toast.success("余额已清零")
      await Promise.all([loadUsers(), loadStats(), loadTransactions()])
    },
    [loadUsers, loadStats, loadTransactions],
  )

  const deleteAdminUser = useCallback(
    async (user: string) => {
      await adminFetch<{ ok: boolean }>("/api/admin/users/delete", {
        method: "POST",
        body: JSON.stringify({ user }),
      })
      toast.success("账号已删除，所有设备将自动退出")
      await Promise.all([loadUsers(), loadStats(), loadTransactions(), loadKeys(), loadRhPool()])
    },
    [loadUsers, loadStats, loadTransactions, loadKeys, loadRhPool],
  )

  const reviewPayment = useCallback(
    async (id: string, action: "approve" | "reject") => {
      await adminFetch<{ ok: boolean }>("/api/admin/payments/review", {
        method: "POST",
        body: JSON.stringify({ id, action }),
      })
      toast.success(action === "approve" ? "已通过" : "已拒绝")
      await Promise.all([loadPayments(), loadStats(), loadUsers(), loadTransactions()])
    },
    [loadPayments, loadStats, loadUsers, loadTransactions],
  )

  const toggleKey = useCallback(
    async (id: string, currentStatus: "enabled" | "disabled") => {
      const next = currentStatus === "enabled" ? "disabled" : "enabled"
      await adminFetch<{ ok: boolean }>(`/api/admin/keys/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      })
      toast.success(next === "enabled" ? "已启用" : "已禁用")
      loadKeys()
    },
    [loadKeys],
  )

  const createAdminKey = useCallback(async (payload: { user?: string; display_name: string; total_quota: number; group: string }) => {
    const d = await adminFetch<{ ok: boolean; api_key: string }>("/api/admin/keys", {
      method: "POST",
      body: JSON.stringify(payload),
    })
    toast.success("令牌已创建，请立即保存完整密钥")
    await loadKeys()
    return d.api_key
  }, [loadKeys])

  const updateAdminKey = useCallback(async (id: string, patch: { display_name?: string; total_quota?: number; group?: string; status?: "enabled" | "disabled" }) => {
    await adminFetch<{ ok: boolean }>(`/api/admin/keys/${id}`, { method: "PATCH", body: JSON.stringify(patch) })
    toast.success("令牌已更新")
    await loadKeys()
  }, [loadKeys])

  const deleteAdminKey = useCallback(async (id: string) => {
    await adminFetch<{ ok: boolean }>(`/api/admin/keys/${id}`, { method: "DELETE" })
    toast.success("令牌已删除")
    await loadKeys()
  }, [loadKeys])

  const updateAdminUser = useCallback(async (id: string, patch: { username?: string; email?: string; password?: string }) => {
    await adminFetch<{ ok: boolean }>(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(patch) })
    toast.success("账号资料已同步")
    await loadUsers()
  }, [loadUsers])

  return {
    isLoggedIn: !!pwd,
    pwd,
    login,
    logout,
    loginErr,
    loggingIn,
    activeTab,
    setActiveTab,
    // stats
    stats,
    statsLoading,
    reloadStats: loadStats,
    sweepStuckJobs,
    sweepRecords,
    sweepTotal,
    sweepRefundTotal,
    // users
    userQuery,
    setUserQuery,
    userPage,
    setUserPage,
    users,
    usersTotal,
    usersLoading,
    reloadUsers: loadUsers,
    adjustBalance,
    clearBalance,
    deleteAdminUser,
    updateAdminUser,
    pageSize: PAGE_SIZE,
    // payments
    payStatus,
    setPayStatus,
    payPage,
    setPayPage,
    payments,
    paymentsTotal,
    paymentsLoading,
    reloadPayments: loadPayments,
    reviewPayment,
    // transactions
    txUser,
    setTxUser,
    txPage,
    setTxPage,
    transactions,
    txTotal,
    txLoading,
    reloadTransactions: loadTransactions,
    // API 调用日志
    logsPage,
    loginLogs,
    loginLogsTotal,
    loginLogsLoading,
    loginLogsPage,
    loginLogsOnlyFailed,
    loginLogsRole,
    setLoginLogsPage,
    setLoginLogsOnlyFailed,
    setLoginLogsRole,
    reloadLoginLogs: loadLoginLogs,
    clearLoginLogs,
    setLogsPage,
    adminLogs,
    logsTotal,
    logsLoading,
    reloadAdminLogs: loadAdminLogs,
    // keys
    keysPage,
    setKeysPage,
    keys,
    keysTotal,
    keysLoading,
    reloadKeys: loadKeys,
    toggleKey,
    createAdminKey,
    updateAdminKey,
    deleteAdminKey,
    // rh pool
    rhPoolPage,
    setRhPoolPage,
    rhPoolStatus,
    setRhPoolStatus,
    rhPool,
    rhPoolTotal,
    rhPoolFree,
    rhPoolAssigned,
    rhPoolDisabled,
    rhPoolReclaim,
    rhPoolLoading,
    reloadRhPool: loadRhPool,
    importRhKeys,
    releaseRhKey,
    deleteRhKey,
    disableRhKey,
    enableRhKey,
    rebindRhKeyOriginal,
    lookupUserRhKeys,
    grantRhKey,
    assignRhKey,
    grantExternalRhKey,
    // settings
    settings,
    settingsLoading,
    reloadSettings: loadSettings,
    saveSettings,
    channelStatus,
    channelLoading,
    reloadChannelStatus: loadChannelStatus,
    // pricing
    pricingOverrides,
    pricingLoading,
    reloadPricing: loadPricing,
    savePricing,
    resetPricing,
    rateSyncing,
    syncPricingRates,
    // custom models（模型管理）
    customModels,
    customModelsLoading,
    reloadCustomModels: loadCustomModels,
    saveCustomModel,
    toggleCustomModel,
    deleteCustomModel,
  }
}

export type AdminLoginLog = {
  id: string
  kind: string
  role: string
  account: string
  path: string
  status: number
  ok: boolean
  ip: string
  ua: string
  created: string
}
