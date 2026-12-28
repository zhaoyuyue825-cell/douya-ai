import { useEffect } from "react"
import { Toaster, toast } from "sonner"
import { Crown } from "lucide-react"
import type { useMembership } from "./useMembership"
import { MembershipHero } from "@/components/membership/MembershipHero"
import { PlanGrid } from "@/components/membership/PlanGrid"
import { PurchaseDialog } from "@/components/membership/PurchaseDialog"
import { ActivationPanel } from "@/components/membership/ActivationPanel"
import { BenefitsMeter } from "@/components/membership/BenefitsMeter"
import { MembershipRecords } from "@/components/membership/MembershipRecords"

export function MembershipPage(p: ReturnType<typeof useMembership>) {
  useEffect(() => {
    if (p.errMsg) toast.error(p.errMsg)
  }, [p.errMsg])

  useEffect(() => {
    if (p.activateOk) {
      toast.success(p.activateOk)
      p.setActivateOk("")
    }
  }, [p.activateOk, p.setActivateOk])

  return (
    <div className="relative min-h-full space-y-8 pb-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* 背景装饰 */}
      <div className="pointer-events-none absolute inset-x-0 -top-6 h-64 bg-gradient-to-br from-primary/10 via-transparent to-transparent blur-2xl" aria-hidden />

      <div className="relative">
        <div className="flex items-center gap-2 text-xs tracking-widest uppercase text-primary font-semibold mb-3">
          <Crown className="h-4 w-4" />
          Douya Membership
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
          会员中心 · <span className="text-primary">解锁更高并发与优先权益</span>
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          黄金会员独享 20 线并发与 4 个上游通道，账户余额一键开通即生效；续费自动顺延一个月。
        </p>
      </div>

      <div className="relative rounded-2xl bg-card/70 shadow-md border border-border p-5 sm:p-6">
        <MembershipHero
          membership={p.membership}
          balance={p.wallet?.balance ?? null}
          remainingDays={p.remainingDays}
          loading={p.loadingSummary}
          onRenew={() => {
            if (p.membership && p.membership.tier !== "free") {
              // 现在只有黄金一档，续费统一开通黄金
              p.openPurchase("gold")
            } else {
              document.getElementById("plans")?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          }}
        />
      </div>

      <div id="plans" className="relative rounded-2xl bg-card/70 shadow-md border border-border p-5 sm:p-6 scroll-mt-20">
        <PlanGrid
          currentTier={p.membership?.tier ?? null}
          buyingTier={p.purchasing && p.pendingPlan ? p.pendingPlan : null}
          onBuy={p.openPurchase}
        />
      </div>

      <ActivationPanel
        latestCode={p.latestCode}
        latestTier={p.latestTier}
        activateCode={p.activateCode}
        onCodeChange={(v) => {
          p.setActivateCode(v)
          if (p.activateErr) p.setActivateErr("")
        }}
        activating={p.activating}
        activateErr={p.activateErr}
        activateOk={p.activateOk}
        inputRef={p.activateInputRef}
        onActivate={p.doActivate}
        onDismissLatest={p.clearLatestCode}
      />

      <BenefitsMeter membership={p.membership} />

      <MembershipRecords records={p.records} />

      <PurchaseDialog
        open={p.dialogOpen}
        plan={p.pendingPlan}
        purchasing={p.purchasing}
        purchaseErr={p.purchaseErr}
        insufficient={p.insufficient}
        balanceAfter={p.previewAfterBalance}
        onClose={p.closePurchase}
        onConfirm={p.confirmPurchase}
      />

      <Toaster position="top-center" richColors />
    </div>
  )
}
