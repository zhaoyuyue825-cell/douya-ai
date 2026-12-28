import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { authFetch, pb, fetchWallet, type WalletSummary } from "@/lib/api"
import { douyaMe, getDouyaUser } from "@/lib/douyaAuth"

// 历史上存在过白金/钻石档，后端对旧订单仍可能返回这两个值，权益已统一归一到黄金
export type MembershipTier = "free" | "gold" | "platinum" | "diamond"

export type MembershipStatus = {
  tier: MembershipTier
  tier_name: string
  expires_at: string
  is_active: boolean
  concurrency_limit: number
}

export type PlanKey = "gold"

export type PlanDef = {
  tier: PlanKey
  name: string
  price: number
  concurrency: number
  tagline: string
  perks: string[]
}

export const PLANS: PlanDef[] = [
  {
    tier: "gold",
    name: "黄金会员",
    price: 99,
    concurrency: 20,
    tagline: "20 线高并发，一个档位全部搞定",
    perks: [
      "20 线并发调用",
      "4 个上游 API 通道自动调度",
      "高峰任务优先调度",
      "调用日志完整保留",
      "专属工单支持",
    ],
  },
]

export const PLAN_MAP: Record<PlanKey, PlanDef> = PLANS.reduce((acc, p) => {
  acc[p.tier] = p
  return acc
}, {} as Record<PlanKey, PlanDef>)

export type RecordStatus = "pending" | "activated"

export type MembershipRecord = {
  id: string
  tier: MembershipTier
  planName: string
  price: number
  codeMasked: string
  codeFull?: string
  purchasedAt: string
  activatedAt?: string
  status: RecordStatus
}

type PurchaseResp = {
  ok: boolean
  message?: string
  tier: PlanKey
  tier_name: string
  registration_code: string
  charged: number
  balance: number
  concurrency_limit: number
}

type RecordsResp = {
  ok: boolean
  records: Array<{
    id: string
    tier: MembershipTier
    plan_name: string
    price: number
    code_masked: string
    registration_code?: string
    purchased_at: string
    activated_at?: string
    status: RecordStatus
  }>
}

type ActivateResp = MembershipStatus & { ok: boolean; message?: string }

const RECORDS_KEY_PREFIX = "membership_records_v1"

function currentUserId(): string {
  const u = getDouyaUser()
  return u?.id || "anon"
}

function recordsKey(): string {
  return `${RECORDS_KEY_PREFIX}_${currentUserId()}`
}

function readRecords(): MembershipRecord[] {
  try {
    const raw = sessionStorage.getItem(recordsKey())
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeRecords(records: MembershipRecord[]) {
  try {
    sessionStorage.setItem(recordsKey(), JSON.stringify(records))
  } catch {}
}

export function useMembership() {
  const [membership, setMembership] = useState<MembershipStatus | null>(null)
  const [wallet, setWallet] = useState<WalletSummary | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(true)
  const [errMsg, setErrMsg] = useState("")

  const [pendingPlan, setPendingPlan] = useState<PlanKey | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [purchasing, setPurchasing] = useState(false)
  const [purchaseErr, setPurchaseErr] = useState("")
  const [insufficient, setInsufficient] = useState<{ balance: number; required: number } | null>(null)

  const [latestCode, setLatestCode] = useState("")
  const [latestTier, setLatestTier] = useState<PlanKey | null>(null)

  const [activateCode, setActivateCode] = useState("")
  const [activating, setActivating] = useState(false)
  const [activateErr, setActivateErr] = useState("")
  const [activateOk, setActivateOk] = useState("")
  const activateInputRef = useRef<HTMLInputElement | null>(null)

  const [records, setRecords] = useState<MembershipRecord[]>(() => readRecords())

  // keep sessionStorage in sync
  useEffect(() => {
    writeRecords(records)
  }, [records])

  const refreshWallet = useCallback(async () => {
    try {
      const w = await fetchWallet()
      setWallet(w)
      return w
    } catch {
      return null
    }
  }, [])

  const refreshRecords = useCallback(async () => {
    const r = await authFetch(`${pb()}/api/douya/membership/records`)
    if (!r.ok) throw new Error("获取会员记录失败")
    const data = (await r.json()) as RecordsResp
    const next = (data.records || []).map((record) => ({
      id: record.id,
      tier: record.tier,
      planName: record.plan_name,
      price: Number(record.price || 0),
      codeMasked: record.code_masked,
      codeFull: record.registration_code || undefined,
      purchasedAt: record.purchased_at,
      activatedAt: record.activated_at || undefined,
      status: record.status,
    }))
    setRecords(next)
    return next
  }, [])

  const loadAll = useCallback(async () => {
    setLoadingSummary(true)
    setErrMsg("")
    try {
      const r = await authFetch(`${pb()}/api/douya/membership/status`)
      if (r.status === 401) {
        setErrMsg("请先登录")
        setMembership(null)
        return
      }
      if (!r.ok) throw new Error("获取会员状态失败")
      const data = (await r.json()) as MembershipStatus
      setMembership(data)
      await Promise.all([refreshWallet(), refreshRecords(), douyaMe().catch(() => null)])
    } catch (e) {
      setErrMsg((e as Error).message)
    } finally {
      setLoadingSummary(false)
    }
  }, [refreshRecords, refreshWallet])

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openPurchase = useCallback((tier: PlanKey) => {
    setPendingPlan(tier)
    setPurchaseErr("")
    setInsufficient(null)
    setDialogOpen(true)
  }, [])

  const closePurchase = useCallback(() => {
    if (purchasing) return
    setDialogOpen(false)
    setPurchaseErr("")
    setInsufficient(null)
  }, [purchasing])

  const confirmPurchase = useCallback(async () => {
    if (!pendingPlan) return
    setPurchasing(true)
    setPurchaseErr("")
    setInsufficient(null)
    try {
      const r = await authFetch(`${pb()}/api/douya/membership/purchase`, {
        method: "POST",
        body: JSON.stringify({ tier: pendingPlan }),
      })
      const data = await r.json().catch(() => ({}))
      if (r.status === 402) {
        setInsufficient({
          balance: Number(data.balance ?? 0),
          required: Number(data.required ?? PLAN_MAP[pendingPlan].price),
        })
        setPurchaseErr(data.message || "余额不足")
        return
      }
      if (!r.ok || !data.ok) {
        setPurchaseErr(data.message || data.error || "购买失败，请稍后再试")
        return
      }
      const okData = data as PurchaseResp
      setLatestCode(okData.registration_code)
      setLatestTier(okData.tier)
      setActivateCode(okData.registration_code)
      setDialogOpen(false)
      if (typeof okData.balance === "number") {
        setWallet((w) => (w ? { ...w, balance: okData.balance } : w))
      } else {
        refreshWallet()
      }
      // 购买已自动激活，刷新会员状态，让界面立即显示新档位
      await Promise.all([refreshRecords(), loadAll()])
    } catch (e) {
      setPurchaseErr((e as Error).message || "购买失败")
    } finally {
      setPurchasing(false)
    }
  }, [pendingPlan, refreshRecords, refreshWallet])

  const doActivate = useCallback(async () => {
    const code = activateCode.trim()
    if (!code) {
      setActivateErr("请输入注册码")
      return
    }
    setActivating(true)
    setActivateErr("")
    setActivateOk("")
    try {
      const r = await authFetch(`${pb()}/api/douya/membership/activate`, {
        method: "POST",
        body: JSON.stringify({ code }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok || !data.ok) {
        setActivateErr(data.message || data.error || "激活失败")
        return
      }
      const okData = data as ActivateResp
      setMembership({
        tier: okData.tier,
        tier_name: okData.tier_name,
        expires_at: okData.expires_at,
        is_active: okData.is_active,
        concurrency_limit: okData.concurrency_limit,
      })
      setActivateOk(okData.message || "激活成功")
      await Promise.all([refreshWallet(), refreshRecords(), douyaMe().catch(() => null)])
      setLatestCode("")
      setLatestTier(null)
    } catch (e) {
      setActivateErr((e as Error).message || "激活失败")
    } finally {
      setActivating(false)
    }
  }, [activateCode, refreshRecords, refreshWallet])

  const previewAfterBalance = useMemo(() => {
    if (!wallet || !pendingPlan) return null
    return Math.max(0, wallet.balance - PLAN_MAP[pendingPlan].price)
  }, [wallet, pendingPlan])

  const remainingDays = useMemo(() => {
    if (!membership || !membership.expires_at) return null
    const t = new Date(membership.expires_at).getTime()
    if (Number.isNaN(t)) return null
    return Math.ceil((t - Date.now()) / 86400000)
  }, [membership])

  return {
    // data
    membership,
    wallet,
    loadingSummary,
    errMsg,
    records,
    remainingDays,
    // purchase
    pendingPlan,
    dialogOpen,
    purchasing,
    purchaseErr,
    insufficient,
    previewAfterBalance,
    openPurchase,
    closePurchase,
    confirmPurchase,
    // latest code
    latestCode,
    latestTier,
    clearLatestCode: () => {
      setLatestCode("")
      setLatestTier(null)
    },
    // activation
    activateCode,
    setActivateCode,
    activating,
    activateErr,
    setActivateErr,
    activateOk,
    setActivateOk,
    activateInputRef,
    doActivate,
    // refresh
    reload: loadAll,
  }
}
