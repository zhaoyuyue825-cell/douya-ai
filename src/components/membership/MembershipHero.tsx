import { Crown, CalendarDays, Wallet as WalletIcon, Sparkles, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Link } from "react-router-dom"
import type { MembershipStatus } from "@/pages/Membership/useMembership"

type Props = {
  membership: MembershipStatus | null
  balance: number | null
  remainingDays: number | null
  loading: boolean
  onRenew: () => void
}

export function MembershipHero({ membership, balance, remainingDays, loading, onRenew }: Props) {
  if (loading || !membership) {
    return <Skeleton className="h-44 w-full rounded-2xl" />
  }

  const free = membership.tier === "free"
  const expired = !free && (!membership.is_active || (remainingDays !== null && remainingDays < 0))
  const displayDays = remainingDays === null ? null : remainingDays < 0 ? 0 : remainingDays

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card shadow-md border border-border p-6 sm:p-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="absolute -top-10 -right-10 h-40 w-40 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
      <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs tracking-widest uppercase text-primary font-semibold">
            <Crown className="h-4 w-4" />
            会员中心
          </div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">{membership.tier_name}</h2>
            {free ? (
              <span className="rounded-full bg-muted px-3 py-0.5 text-xs text-muted-foreground">未开通</span>
            ) : expired ? (
              <span className="rounded-full bg-destructive/10 text-destructive px-3 py-0.5 text-xs font-semibold">已过期</span>
            ) : (
              <span className="rounded-full bg-primary/10 text-primary px-3 py-0.5 text-xs font-semibold ring-1 ring-primary/20">生效中</span>
            )}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" />
              {free
                ? "开通后立享更多并发与优先权益"
                : expired
                  ? "会员已到期，续费恢复权益"
                  : membership.expires_at
                    ? `到期时间：${new Date(membership.expires_at).toLocaleDateString("zh-CN")}`
                    : "长期有效"}
            </span>
            {!free && !expired && displayDays !== null && (
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                剩余 <b className="text-primary">{displayDays}</b> 天
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 lg:min-w-[220px]">
          <div className="rounded-xl bg-background/60 border border-border px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <WalletIcon className="h-4 w-4" />
              账户余额
            </div>
            <div className="text-xl font-bold text-foreground">
              ¥{(balance ?? 0).toFixed(2)}
            </div>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" className="flex-1">
              <Link to="/console/wallet">去充值</Link>
            </Button>
            <Button
              onClick={onRenew}
              className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20"
            >
              {free ? "立即开通" : "续费会员"}
            </Button>
          </div>
          {free && (
            <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              开通会员后获得注册码，激活后立即生效。
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
