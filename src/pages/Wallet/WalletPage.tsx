import type { useWallet } from "./useWallet"
import { BalanceCard } from "@/components/wallet/BalanceCard"
import { StatCards } from "@/components/wallet/StatCards"
import { TransactionsTable } from "@/components/wallet/TransactionsTable"
import { ChargeDialog } from "@/components/overview/ChargeDialog"
import { Toaster, toast } from "sonner"
import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { CreditCard } from "lucide-react"

export function WalletPage(p: ReturnType<typeof useWallet>) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [chargeOpen, setChargeOpen] = useState(p.chargeOpen || searchParams.get("recharge") === "1")
  useEffect(() => { if (p.errMsg) toast.error(p.errMsg) }, [p.errMsg])
  useEffect(() => {
    if (searchParams.get("recharge") === "1") {
      setChargeOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete("recharge")
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card shadow-md border border-border p-6">
        <div className="flex items-center gap-3 mb-1">
          <span className="h-2 w-2 rounded-full bg-primary" />
          <h1 className="text-2xl font-bold text-foreground">我的钱包</h1>
          <span className="ml-2 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-xs font-semibold">充值即到账</span>
        </div>
        <p className="text-sm text-muted-foreground">充值余额用于 API 调用扣费，按实际调用结算</p>
        <Button
          size="lg"
          className="mt-4 h-12 px-6 text-base font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20 rounded-xl"
          onClick={() => setChargeOpen(true)}
        >
          <CreditCard className="h-5 w-5 mr-2" />
          立即充值
        </Button>
      </div>

      {p.loading || !p.summary ? (
        <Skeleton className="h-[480px] rounded-3xl" />
      ) : (
        <BalanceCard balance={p.summary.balance} onCharge={() => setChargeOpen(true)} />
      )}
      <div className="rounded-2xl bg-card shadow-sm border border-border p-5">
        <h3 className="text-sm font-semibold text-foreground mb-2">计费说明</h3>
        <ul className="text-xs text-muted-foreground grid grid-cols-2 2xl:grid-cols-4 gap-2 leading-relaxed">
          <li>· 按次扣费，失败自动退款</li>
          <li>· 每次调用先扣冻结，成功后入账</li>
          <li>· 余额不足时接口返回 402</li>
          <li>· 充值即到账，无任何手续费</li>
        </ul>
      </div>

      {p.loading || !p.summary ? (
        <Skeleton className="h-32 rounded-2xl" />
      ) : (
        <StatCards s={p.summary} />
      )}

      <TransactionsTable items={p.transactions} />

      <ChargeDialog
        open={chargeOpen}
        onOpenChange={setChargeOpen}
        onSuccess={() => { p.load() }}
      />
      <Toaster position="top-center" richColors />
    </div>
  )
}
