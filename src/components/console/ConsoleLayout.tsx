import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { useEffect, useState } from "react"
import {
  LayoutDashboard, KeyRound, Wallet as WalletIcon, BookOpen,
  Sprout, ChevronRight, Plus, LogOut, Menu, X, Crown,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { DouyaUserMenu } from "@/components/auth/DouyaUserMenu"
import { Button } from "@/components/ui/button"
import { fetchWallet } from "@/lib/api"
import { douyaMe, getDouyaToken, clearDouyaSession, DOUYA_SESSION_CHANGED, type DouyaUser } from "@/lib/douyaAuth"
import { DouyaAuthDialog } from "@/components/auth/DouyaAuthDialog"
import { useIsDesktop } from "@/hooks/useIsDesktop"

const NAV = [
  { to: "/console", label: "看板", labelLong: "数据看板", icon: LayoutDashboard, end: true },
  { to: "/console/tokens", label: "令牌", labelLong: "令牌管理", icon: KeyRound },
  { to: "/console/wallet", label: "钱包", labelLong: "钱包管理", icon: WalletIcon },
  { to: "/console/membership", label: "会员", labelLong: "会员中心", icon: Crown },
  { to: "/console/docs", label: "文档", labelLong: "API 文档", icon: BookOpen },
]

const CRUMB: Record<string, string> = {
  "/console": "数据看板",
  "/console/tokens": "令牌管理",
  "/console/wallet": "钱包管理",
  "/console/membership": "会员中心",
  "/console/docs": "API 文档",
}

export function ConsoleLayout() {
  const currentLocation = useLocation()
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()
  const [balance, setBalance] = useState<number | null>(null)
  const [me, setMe] = useState<DouyaUser | null>(null)
  const [loggedIn, setLoggedIn] = useState<boolean>(!!getDouyaToken())
  const [authOpen, setAuthOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    const token = getDouyaToken()
    if (!token) {
      setLoggedIn(false)
      setBalance(null)
      setMe(null)
      return
    }
    setLoggedIn(true)
    douyaMe()
      .then((u) => { if (u) { setBalance(Number(u.balance || 0)); setMe(u) } })
      .catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!loggedIn) return
    let alive = true
    let lastRefreshAt = 0
    const refresh = (force = false) => {
      if (!alive) return
      if (!force && typeof document !== "undefined" && document.hidden) return
      const now = Date.now()
      if (!force && now - lastRefreshAt < 3000) return
      lastRefreshAt = now
      fetchWallet().then((w) => { if (alive) setBalance(w.balance) }).catch(() => {})
      douyaMe().then((u) => { if (alive && u) setMe(u) }).catch(() => {})
    }
    refresh(true)
    const t = setInterval(() => refresh(false), 30000)
    // 会员开通/激活、充值等操作会派发会话变更事件，收到后节流刷新余额（绝不触发死循环）
    const onSessionChanged = () => { refresh(false) }
    window.addEventListener(DOUYA_SESSION_CHANGED, onSessionChanged)
    return () => {
      alive = false
      clearInterval(t)
      window.removeEventListener(DOUYA_SESSION_CHANGED, onSessionChanged)
    }
  }, [loggedIn])

  const crumb = CRUMB[currentLocation.pathname] || "控制台"

  if (!loggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full mx-auto bg-card shadow-lg rounded-2xl p-6 border border-border text-center space-y-4">
          <Sprout className="h-12 w-12 text-primary mx-auto" />
          <h1 className="text-2xl font-bold text-foreground">登录后使用控制台</h1>
          <p className="text-muted-foreground text-sm">
            使用豆芽AI独立账号登录,即可创建 API 密钥、查看日志、充值余额。
          </p>
          <Button size="lg" className="w-full bg-primary hover:bg-primary/90 text-primary-foreground h-11" onClick={() => setAuthOpen(true)}>
            去登录 / 注册
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => navigate("/")}>
            返回首页
          </Button>
        </div>
        <DouyaAuthDialog open={authOpen} onOpenChange={setAuthOpen} onSuccess={() => setLoggedIn(true)} />
      </div>
    )
  }

  const handleLogout = () => {
    clearDouyaSession()
    setLoggedIn(false)
    setMobileMenuOpen(false)
    navigate("/")
  }

  // ============ 桌面布局 ============
  if (isDesktop) {
    return (
      <div className="min-h-screen bg-muted/30 flex flex-row">
        <aside className="w-60 shrink-0 bg-card border-r border-border flex-col h-screen sticky top-0 flex">
          <Link to="/" className="h-16 flex items-center gap-2 px-5 border-b border-border">
            <div className="h-8 w-8 rounded-lg bg-primary/15 flex items-center justify-center">
              <Sprout className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="font-bold text-foreground leading-tight">豆芽AI</div>
              <div className="text-[10px] text-muted-foreground leading-tight">AI 生图 · 视频接口</div>
            </div>
          </Link>
          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {NAV.map((item) => {
              const Icon = item.icon
              return (
                <NavLink key={item.to} to={item.to} end={item.end}
                  className={({ isActive }) => cn(
                    "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
                    isActive ? "bg-primary text-primary-foreground shadow-sm font-medium" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}>
                  <Icon className="h-4 w-4" />
                  <span>{item.labelLong}</span>
                </NavLink>
              )
            })}
          </nav>
          <div className="p-3 border-t border-border">
            <DouyaUserMenu className="flex flex-col gap-2" />
          </div>
        </aside>

        <main className="flex-1 flex flex-col min-w-0">
          <header className="h-16 bg-card/80 backdrop-blur border-b border-border px-6 flex items-center justify-between sticky top-0 z-20">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>控制台</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-foreground font-medium">{crumb}</span>
            </div>
            <div className="flex items-center gap-3">
              {me && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-sm">
                  <Crown className="h-3.5 w-3.5 text-primary" />
                  <span className="font-semibold text-primary">
                    {me.membership_active ? me.membership_tier_name : "普通用户"}
                  </span>
                  {me.membership_active && me.membership_expires_at && (
                    <span className="text-xs text-muted-foreground">
                      到期 {(() => { const d = new Date(me.membership_expires_at); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}` })()}
                    </span>
                  )}
                </div>
              )}
              {balance !== null && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/70 border border-border text-sm">
                  <span className="text-muted-foreground">余额</span>
                  <span className="font-semibold text-primary">¥{balance.toFixed(2)}</span>
                  <Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => navigate("/console/wallet")}>
                    <Plus className="h-3 w-3 mr-1" />充值
                  </Button>
                </div>
              )}
            </div>
          </header>
          <div className="flex-1 p-6 overflow-auto">
            <Outlet />
          </div>
        </main>
      </div>
    )
  }

  // ============ 移动布局 ============
  return (
    <div className="min-h-screen bg-muted/30 flex flex-col pb-20">
      <div className="sticky top-0 z-20 h-12 bg-card/95 backdrop-blur border-b border-border flex items-center justify-between px-3 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => setMobileMenuOpen(true)}>
            <Menu className="w-5 h-5" />
          </Button>
          <Link to="/" className="flex items-center gap-1.5 min-w-0">
            <div className="h-7 w-7 rounded-md bg-primary/15 flex items-center justify-center shrink-0">
              <Sprout className="h-4 w-4 text-primary" />
            </div>
            <span className="font-bold text-sm truncate">豆芽AI</span>
          </Link>
        </div>
        {balance !== null && (
          <Button size="sm" variant="secondary" className="h-8 px-2.5 text-xs shrink-0 gap-1" onClick={() => navigate("/console/wallet")}>
            <span className="text-muted-foreground">余额</span>
            <span className="font-semibold text-primary">¥{balance.toFixed(2)}</span>
            <Plus className="h-3 w-3" />
          </Button>
        )}
      </div>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] bg-card flex flex-col h-full shadow-2xl animate-in slide-in-from-left">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/15 flex items-center justify-center">
                  <Sprout className="h-5 w-5 text-primary" />
                </div>
                <div className="leading-tight">
                  <div className="font-bold text-sm">豆芽AI</div>
                  <div className="text-[10px] text-muted-foreground">AI 生图 · 视频接口</div>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) => cn(
                      "flex items-center gap-3 px-3 py-3 rounded-lg text-base transition-colors",
                      isActive ? "bg-primary/10 text-primary font-medium ring-1 ring-primary/20" : "text-foreground/80 hover:bg-muted hover:text-foreground"
                    )}>
                    <Icon className="h-5 w-5" />
                    <span className="flex-1 text-left">{item.labelLong}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </NavLink>
                )
              })}
            </nav>
            <div className="p-3 border-t border-border space-y-2">
              <DouyaUserMenu className="flex flex-col gap-2" />
              <Button variant="outline" className="w-full justify-start text-muted-foreground hover:text-destructive hover:border-destructive/40" onClick={handleLogout}>
                <LogOut className="w-4 h-4 mr-2" />退出登录
              </Button>
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1 min-w-0">
        <div className="px-4 pt-3 pb-1">
          <h2 className="text-lg font-bold">{crumb}</h2>
        </div>
        <div className="p-4">
          <Outlet />
        </div>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.05)] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16">
          {NAV.map((item) => {
            const Icon = item.icon
            const fullPath = item.to
            const isActive = item.end
              ? currentLocation.pathname === fullPath
              : currentLocation.pathname.startsWith(fullPath + "/") || currentLocation.pathname === fullPath
            return (
              <NavLink key={item.to} to={item.to} end={item.end}
                className={cn("flex flex-col items-center justify-center gap-0.5 relative", isActive ? "text-primary" : "text-muted-foreground")}>
                <Icon className={cn("w-5 h-5", isActive && "stroke-[2.5]")} />
                <span className="text-[11px] font-medium">{item.label}</span>
              </NavLink>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
