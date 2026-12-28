import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { getPocketBaseUrl } from "@/lib/pb"

// 手机版管理后台（/admin-m）逻辑层：聚焦「给用户手动充值/扣款」单一主场景。
// 鉴权与桌面后台共用同一把管理员密码（localStorage admin_pwd），所有接口带 x-admin-password 头。
const PWD_KEY = "admin_pwd"

export type MobileUser = {
  id: string
  username: string
  email: string
  balance: number
}

export type LastCharge = {
  username: string
  delta: number
  newBalance: number
}

function readPwd(): string {
  try {
    return localStorage.getItem(PWD_KEY) || ""
  } catch {
    return ""
  }
}

function writePwd(v: string) {
  try {
    if (v) localStorage.setItem(PWD_KEY, v)
    else localStorage.removeItem(PWD_KEY)
  } catch {
    /* ignore */
  }
}

async function mobileFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const sep = path.includes("?") ? "&" : "?"
  const pwd = readPwd()
  const res = await fetch(`${getPocketBaseUrl()}${path}${sep}_fresh=${new Date().getTime()}`, {
    ...init,
    cache: "no-store",
    headers: {
      // 下划线与连字符两种头都带：后台各接口读取的写法不完全一致，双写保证鉴权必中
      "x-admin-password": pwd,
      x_admin_password: pwd,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  })
  if (!res.ok) {
    let msg = `请求失败（${res.status}）`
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

export function useAdminMobile() {
  const [authState, setAuthState] = useState<"checking" | "locked" | "open">("checking")
  const [pwdInput, setPwdInput] = useState("")
  const [authErr, setAuthErr] = useState("")
  const [loggingIn, setLoggingIn] = useState(false)

  const [kw, setKw] = useState("")
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<MobileUser[]>([])
  const [searched, setSearched] = useState(false)
  const [selUser, setSelUser] = useState<MobileUser | null>(null)

  const [amount, setAmountRaw] = useState("")
  const [reason, setReason] = useState("手动充值")
  const [submitting, setSubmitting] = useState(false)
  const [confirmArm, setConfirmArm] = useState(false)
  const [lastCharge, setLastCharge] = useState<LastCharge | null>(null)

  // 进入页面时若本机已存密码，静默验证一次（与桌面后台同钥匙，免重复输入）
  useEffect(() => {
    let alive = true
    const saved = readPwd()
    if (!saved) {
      setAuthState("locked")
      return
    }
    mobileFetch<{ ok: boolean }>("/api/admin/ping")
      .then(() => {
        if (alive) setAuthState("open")
      })
      .catch(() => {
        if (alive) setAuthState("locked")
      })
    return () => {
      alive = false
    }
  }, [])

  const login = useCallback(async () => {
    const v = pwdInput.trim()
    if (!v) {
      setAuthErr("请输入管理员密码")
      return
    }
    setLoggingIn(true)
    setAuthErr("")
    try {
      writePwd(v)
      await mobileFetch<{ ok: boolean }>("/api/admin/ping")
      setAuthState("open")
      setPwdInput("")
      toast.success("已进入管理后台")
    } catch (e) {
      writePwd("")
      setAuthState("locked")
      setAuthErr((e as Error).message || "密码不正确")
    } finally {
      setLoggingIn(false)
    }
  }, [pwdInput])

  const logout = useCallback(() => {
    writePwd("")
    setAuthState("locked")
    setKw("")
    setSearchResults([])
    setSearched(false)
    setSelUser(null)
    setAmountRaw("")
    setConfirmArm(false)
    setLastCharge(null)
  }, [])

  const searchUser = useCallback(async () => {
    const q = kw.trim()
    if (!q) {
      toast.error("请输入用户名或邮箱")
      return
    }
    setSearching(true)
    setSelUser(null)
    setLastCharge(null)
    try {
      const d = await mobileFetch<{ ok: boolean; items: MobileUser[] }>(
        `/api/admin/users/lookup?kw=${encodeURIComponent(q)}`,
      )
      setSearchResults(d.items || [])
      setSearched(true)
    } catch (e) {
      toast.error((e as Error).message || "查询失败")
      setSearchResults([])
      setSearched(true)
    } finally {
      setSearching(false)
    }
  }, [kw])

  const pickUser = useCallback((u: MobileUser | null) => {
    setSelUser(u)
    setAmountRaw("")
    setConfirmArm(false)
    setLastCharge(null)
  }, [])

  const setAmount = useCallback((v: string) => {
    setAmountRaw(v)
    setConfirmArm(false)
  }, [])

  const submitCharge = useCallback(async () => {
    if (!selUser) return
    const delta = Number(amount)
    if (!delta || isNaN(delta)) {
      toast.error("请输入调整金额（正数充值，负数扣款）")
      return
    }
    if (Math.abs(delta) > 100000) {
      toast.error("单笔金额过大（上限 10 万元），请分笔操作")
      return
    }
    setSubmitting(true)
    try {
      const d = await mobileFetch<{ ok: boolean; applied_delta: number; new_balance: number }>(
        "/api/admin/users/adjust",
        {
          method: "POST",
          body: JSON.stringify({ user: selUser.id, delta, reason: reason.trim() || "手动充值" }),
        },
      )
      const nb = Number(d.new_balance) || 0
      setSelUser({ ...selUser, balance: nb })
      setLastCharge({ username: selUser.username, delta: Number(d.applied_delta) || delta, newBalance: nb })
      toast.success(delta > 0 ? `充值成功，新余额 ¥${nb.toFixed(2)}` : `扣款成功，新余额 ¥${nb.toFixed(2)}`)
      setAmountRaw("")
      setConfirmArm(false)
    } catch (e) {
      toast.error((e as Error).message || "操作失败")
    } finally {
      setSubmitting(false)
    }
  }, [selUser, amount, reason])

  const armConfirm = useCallback(() => setConfirmArm(true), [])
  const disarmConfirm = useCallback(() => setConfirmArm(false), [])

  return {
    authState,
    pwdInput,
    setPwdInput,
    authErr,
    loggingIn,
    login,
    logout,
    kw,
    setKw,
    searching,
    searchResults,
    searched,
    searchUser,
    selUser,
    pickUser,
    amount,
    setAmount,
    reason,
    setReason,
    submitting,
    confirmArm,
    armConfirm,
    disarmConfirm,
    submitCharge,
    lastCharge,
  }
}