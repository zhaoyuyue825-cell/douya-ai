import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  BarChart3,
  Users,
  Wallet,
  ReceiptText,
  KeyRound,
  LogOut,
  Sparkles,
  Menu, X,
  Database,
  Settings2,
  ScrollText,
  Ticket,
  Tag,
  ShieldCheck,
  Boxes,
} from "lucide-react"
import type { TabKey } from "@/pages/Admin/useAdmin"
import { useState } from "react"

const items: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "overview", label: "概览", icon: BarChart3 },
  { key: "users", label: "用户", icon: Users },
  { key: "payments", label: "审核", icon: Wallet },
  { key: "transactions", label: "流水", icon: ReceiptText },
  { key: "logs", label: "调用日志", icon: ScrollText },
  { key: "loginlogs", label: "登录日志", icon: ShieldCheck },
  { key: "keys", label: "密钥", icon: KeyRound },
  { key: "pricing", label: "模型定价", icon: Tag },
  { key: "custommodels", label: "模型管理", icon: Boxes },
  { key: "licenses", label: "会员管理", icon: Ticket },
  { key: "rhpool", label: "RH池", icon: Database },
  { key: "settings", label: "系统设置", icon: Settings2 },
]

export function AdminSidebar(props: {
  active: TabKey
  pendingCount: number
  onSelect: (k: TabKey) => void
  onLogout: () => void
  desktop?: boolean
}) {
  const { active, pendingCount, onSelect, onLogout, desktop } = props
  const [mobileOpen, setMobileOpen] = useState(false)

  const content = (
    <>
      <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <div className="font-semibold text-sm">豆芽AI</div>
            <div className="text-xs text-muted-foreground">管理后台</div>
          </div>
        </div>
        {!desktop && (
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setMobileOpen(false)}>
            <X className="w-5 h-5" />
          </Button>
        )}
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {items.map((it) => {
          const Icon = it.icon
          const isActive = active === it.key
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => { onSelect(it.key); setMobileOpen(false) }}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors",
                isActive
                  ? "bg-primary/10 text-primary font-medium ring-1 ring-primary/20"
                  : "text-foreground/80 hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="w-4 h-4" />
              <span className="flex-1 text-left">{it.label}</span>
              {it.key === "payments" && pendingCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[22px] h-6 px-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                  {pendingCount > 99 ? "99+" : pendingCount}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="p-3 border-t border-border">
        <Button
          variant="outline"
          className="w-full justify-start text-muted-foreground hover:text-destructive hover:border-destructive/40"
          onClick={() => { onLogout(); setMobileOpen(false) }}
        >
          <LogOut className="w-4 h-4 mr-2" />
          退出登录
        </Button>
      </div>
    </>
  )

  if (desktop) {
    return (
      <aside className="w-56 shrink-0 bg-card border-r border-border flex-col h-screen sticky top-0 flex">
        {content}
      </aside>
    )
  }

  return (
    <>
      <div className="sticky top-0 z-30 h-12 bg-card/95 backdrop-blur border-b border-border flex items-center px-3 gap-2">
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setMobileOpen(true)}>
          <Menu className="w-5 h-5" />
        </Button>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm">豆芽管理</span>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] bg-card flex flex-col h-full shadow-2xl animate-in slide-in-from-left">
            {content}
          </aside>
        </div>
      )}
    </>
  )
}
