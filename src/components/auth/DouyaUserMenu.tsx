import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { clearDouyaSession, DOUYA_SESSION_CHANGED, douyaMe, getDouyaUser, type DouyaUser } from "@/lib/douyaAuth"
import { User, LogOut } from "lucide-react"

function formatExpiry(raw: string): string {
  if (!raw) return ""
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ""
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function DouyaUserMenu({ className }: { className?: string }) {
  const navigate = useNavigate()
  const [user, setUser] = useState<DouyaUser | null>(getDouyaUser())
  useEffect(() => {
    let mounted = true
    // 只在「需要真正拉后端」时调用：首次挂载、窗口重新获得焦点。
    const pull = () => {
      douyaMe()
        .then((u) => { if (mounted) setUser(u) })
        .catch(() => { if (mounted) setUser(getDouyaUser()) })
    }
    // 会话/缓存变更时只把本地最新缓存同步到界面，绝不再发请求，
    // 否则 douyaMe 写缓存→派发 changed→又调 douyaMe 会形成无限重渲染循环。
    const syncFromCache = () => { if (mounted) setUser(getDouyaUser()) }
    pull()
    window.addEventListener(DOUYA_SESSION_CHANGED, syncFromCache)
    window.addEventListener("focus", pull)
    const onStorage = (e: StorageEvent) => {
      const k = e.key || ""
      if (k.startsWith("douya_auth_user") || k.startsWith("douya_auth_token")) {
        syncFromCache()
      }
    }
    window.addEventListener("storage", onStorage)
    return () => {
      mounted = false
      window.removeEventListener(DOUYA_SESSION_CHANGED, syncFromCache)
      window.removeEventListener("focus", pull)
      window.removeEventListener("storage", onStorage)
    }
  }, [])
  function logout() {
    // 最稳妥：清掉所有版本的本地凭证后原地刷新，不依赖任何路径跳转，避免子路径部署时跳错。
    try { clearDouyaSession() } catch {}
    try { setUser(null) } catch {}
    try { window.location.reload() } catch {}
  }
  if (!user) return null
  const tierName = user.membership_active ? user.membership_tier_name : "普通用户"
  const expiry = formatExpiry(user.membership_expires_at)
  return (
    <div className={className}>
      <Button variant="outline" className="gap-2 h-11 px-4" onClick={() => navigate("/console/membership")} title={expiry ? `会员到期：${expiry}` : "开通会员"}>
        <User className="h-4 w-4" />
        <span>{user.username}</span>
        <span className="text-primary font-semibold">{tierName}</span>
        {user.membership_active && expiry && (
          <span className="text-xs text-muted-foreground">到期 {expiry}</span>
        )}
        <span className="text-muted-foreground">¥{Number(user.balance || 0).toFixed(2)}</span>
      </Button>
      <Button variant="outline" className="h-11 px-3 gap-1.5 text-muted-foreground hover:text-destructive" onClick={logout} title="退出登录">
        <LogOut className="h-4 w-4" />
        <span>退出</span>
      </Button>
    </div>
  )
}
