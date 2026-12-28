import type { useAdminMobile } from "./useAdminMobile"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Toaster } from "sonner"
import { ShieldCheck, Search, Loader2, LogOut, User, Wallet, Users, BadgeCheck } from "lucide-react"
import { cn } from "@/lib/utils"

const QUICK_AMOUNTS = [10, 50, 100, 500, 1000]

function fmtMoney(v: number): string {
  return `¥${(Math.round(v * 100) / 100).toFixed(2)}`
}

export function AdminMobilePage(p: ReturnType<typeof useAdminMobile>) {
  // ===== 密码门 / 验证中 =====
  if (p.authState !== "open") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-secondary/20 to-card flex flex-col">
        <Toaster position="top-center" richColors />
        <main className="flex-1 flex items-center justify-center px-5 py-10">
          <section className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-lg p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {p.authState === "checking" ? (
              <div className="py-10 flex flex-col items-center gap-3 text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <span className="text-sm">正在验证身份…</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-md">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight">管理后台</h1>
                    <p className="text-xs text-muted-foreground">豆芽AI · 手机版 · 手动充值</p>
                  </div>
                </div>
                <div className="mt-6 space-y-3">
                  <Input
                    type="password"
                    className="h-12 text-base"
                    placeholder="输入管理员密码"
                    value={p.pwdInput}
                    onChange={(e) => p.setPwdInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && p.login()}
                  />
                  {p.authErr && (
                    <div className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2">
                      {p.authErr}
                    </div>
                  )}
                  <Button
                    className="w-full h-12 text-base bg-primary text-primary-foreground shadow-md"
                    onClick={p.login}
                    disabled={p.loggingIn}
                  >
                    {p.loggingIn ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    进入后台
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">与电脑端管理后台同一把密码</p>
                </div>
              </>
            )}
          </section>
        </main>
        <footer className="px-5 py-4 text-center text-xs text-muted-foreground border-t border-border/60">
          充值即时生效 · 操作会记入流水
        </footer>
      </div>
    )
  }

  // ===== 主界面 =====
  const deltaNum = Number(p.amount)
  const hasAmt = p.amount.trim() !== "" && !isNaN(deltaNum) && deltaNum !== 0
  const isCharge = deltaNum > 0

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-secondary/20 to-card flex flex-col">
      <Toaster position="top-center" richColors />
      <header className="sticky top-0 z-20 h-14 bg-card/90 backdrop-blur border-b border-border flex items-center justify-between px-4 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-sm">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="leading-tight min-w-0">
            <div className="font-semibold text-sm truncate">豆芽管理 · 手机版</div>
            <div className="text-xs text-muted-foreground">手动充值 / 扣款</div>
          </div>
        </div>
        <Button variant="ghost" size="sm" className="h-10 px-3 text-muted-foreground shrink-0" onClick={p.logout}>
          <LogOut className="w-4 h-4 mr-1" />退出
        </Button>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-5 lg:grid lg:grid-cols-[2fr_3fr] lg:gap-5 lg:items-start">
        {/* 左列：hero + 搜索 + 结果 */}
        <div className="space-y-4">
          <section className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-lg animate-in fade-in slide-in-from-bottom-4 duration-500">
            <h1 className="text-3xl font-bold tracking-tight">手动充值</h1>
            <p className="text-xs text-muted-foreground mt-1.5">按用户名或邮箱搜索，给会员余额加钱或扣钱，即时生效</p>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 shadow-md space-y-3">
            <div className="flex gap-2">
              <Input
                className="h-12 text-base"
                placeholder="输入用户名或邮箱"
                value={p.kw}
                onChange={(e) => p.setKw(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && p.searchUser()}
              />
              <Button
                className="h-12 w-14 shrink-0 bg-primary text-primary-foreground shadow-md"
                onClick={p.searchUser}
                disabled={p.searching}
              >
                {p.searching ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
              </Button>
            </div>

            {p.searched && p.searchResults.length === 0 && !p.searching && (
              <div className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                没找到这个用户，换个关键词试试
              </div>
            )}

            {p.searchResults.length > 0 && (
              <div className="space-y-2">
                {p.searchResults.map((u) => {
                  const isSel = p.selUser?.id === u.id
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => p.pickUser(isSel ? null : u)}
                      className={cn(
                        "w-full text-left flex items-center gap-3 rounded-xl border px-3 py-3 transition-all",
                        isSel
                          ? "border-primary/40 bg-primary/5 ring-1 ring-primary/30 shadow-md"
                          : "border-border/60 bg-muted/30 hover:bg-muted hover:shadow-sm",
                      )}
                    >
                      <div className={cn(
                        "w-9 h-9 rounded-full flex items-center justify-center shrink-0",
                        isSel ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                      )}>
                        <User className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-sm truncate flex items-center gap-1.5">
                          {u.username || "（未设置用户名）"}
                          {isSel && <BadgeCheck className="w-3.5 h-3.5 text-primary shrink-0" />}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">{u.email || u.id}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs text-muted-foreground">余额</div>
                        <div className={cn("text-sm font-bold", isSel ? "text-primary" : "text-foreground")}>
                          {fmtMoney(u.balance)}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* 右列：充值面板 */}
        <div className="space-y-4 mt-4 lg:mt-0">
          {!p.selUser ? (
            <section className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
              <Users className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
              <div className="text-sm text-muted-foreground">先在左边搜索并选择用户</div>
            </section>
          ) : (
            <section className="rounded-2xl border border-border bg-card shadow-lg p-4 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-primary/5 border border-primary/20 p-3">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">已选用户</div>
                  <div className="font-semibold text-sm truncate">{p.selUser.username || p.selUser.id}</div>
                  <div className="text-xs text-muted-foreground truncate">{p.selUser.email}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-muted-foreground">当前余额</div>
                  <div className="text-2xl font-bold text-primary">{fmtMoney(p.selUser.balance)}</div>
                </div>
              </div>

              {p.lastCharge && (
                <div className="rounded-xl bg-primary/10 border border-primary/25 px-3 py-2.5 flex items-center gap-2">
                  <BadgeCheck className="w-4 h-4 text-primary shrink-0" />
                  <div className="text-xs">
                    {p.lastCharge.delta > 0 ? "充值成功" : "扣款成功"} · 新余额{" "}
                    <span className="font-bold text-primary">{fmtMoney(p.lastCharge.newBalance)}</span>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">快捷金额</div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_AMOUNTS.map((v) => {
                    const active = p.amount.trim() === String(v)
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => p.setAmount(String(v))}
                        className={cn(
                          "rounded-full px-4 h-10 text-sm font-medium border transition-all",
                          active
                            ? "bg-primary text-primary-foreground border-primary shadow-md scale-105"
                            : "bg-muted/40 text-foreground border-border/60 hover:bg-muted hover:shadow-sm",
                        )}
                      >
                        {v} 元
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">调整金额（元，负数为扣款）</div>
                <Input
                  type="number"
                  step="0.01"
                  className="h-12 text-base"
                  placeholder="如 100 充值，或 -50 扣款"
                  value={p.amount}
                  onChange={(e) => p.setAmount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">备注</div>
                <Input
                  className="h-12 text-base"
                  placeholder="如：手工充值、补偿、退款"
                  value={p.reason}
                  onChange={(e) => p.setReason(e.target.value)}
                />
              </div>

              {hasAmt && (
                <div className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium border",
                  isCharge
                    ? "bg-primary/10 text-primary border-primary/25"
                    : "bg-destructive/10 text-destructive border-destructive/30",
                )}>
                  将{isCharge ? "充值" : "扣款"} {fmtMoney(Math.abs(deltaNum))} 给 {p.selUser.username || p.selUser.id}
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {/* 底部 sticky 操作条（两步确认防误触） */}
      {p.selUser && (
        <div className="sticky bottom-0 z-30 bg-card/95 backdrop-blur border-t border-border shadow-lg px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-3xl mx-auto flex gap-2">
            {p.confirmArm && (
              <Button variant="outline" className="h-14 px-5 shrink-0" onClick={p.disarmConfirm} disabled={p.submitting}>
                取消
              </Button>
            )}
            <Button
              className={cn(
                "flex-1 h-14 text-base font-semibold shadow-md transition-all",
                p.confirmArm
                  ? "bg-destructive text-destructive-foreground"
                  : "bg-primary text-primary-foreground",
                (!hasAmt || p.submitting) && "opacity-50",
              )}
              disabled={!hasAmt || p.submitting}
              onClick={p.confirmArm ? p.submitCharge : p.armConfirm}
            >
              {p.submitting ? (
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              ) : (
                <Wallet className="w-5 h-5 mr-2" />
              )}
              {p.confirmArm
                ? `再点一次确认${isCharge ? "充值" : "扣款"}`
                : hasAmt
                  ? `确认${isCharge ? "充值" : "扣款"} ${fmtMoney(Math.abs(deltaNum))}`
                  : "确认充值"}
            </Button>
          </div>
        </div>
      )}

      <footer className="px-4 py-4 text-center text-xs text-muted-foreground border-t border-border/60">
        充值即时生效 · 操作会记入流水
      </footer>
    </div>
  )
}