import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { AlertTriangle, Loader2, Wallet as WalletIcon } from "lucide-react"
import { Link } from "react-router-dom"
import { PLAN_MAP, type PlanKey } from "@/pages/Membership/useMembership"

type Props = {
  open: boolean
  plan: PlanKey | null
  purchasing: boolean
  purchaseErr: string
  insufficient: { balance: number; required: number } | null
  balanceAfter: number | null
  onClose: () => void
  onConfirm: () => void
}

export function PurchaseDialog({
  open, plan, purchasing, purchaseErr, insufficient, balanceAfter, onClose, onConfirm,
}: Props) {
  const planDef = plan ? PLAN_MAP[plan] : null
  if (!planDef) return null

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-md w-[calc(100%-2rem)] bg-background">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-foreground">确认开通 {planDef.name}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            将从账户余额扣除月费，扣费成功后生成一枚有效期一个月的注册码。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="rounded-xl border border-border bg-card p-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">套餐</span>
              <span className="font-semibold text-foreground">{planDef.name}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">并发额度</span>
              <span className="font-medium text-foreground">{planDef.concurrency} 线</span>
            </div>
            <div className="border-t border-dashed border-border my-2" />
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">应付金额</span>
              <span className="text-2xl font-bold text-primary">¥{planDef.price.toFixed(2)}</span>
            </div>
          </div>

          {insufficient ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3">
              <div className="flex items-start gap-2 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">余额不足</div>
                  <div className="text-xs mt-0.5 text-destructive/90">
                    当前余额 ¥{insufficient.balance.toFixed(2)}，还差 ¥{(insufficient.required - insufficient.balance).toFixed(2)}
                  </div>
                </div>
              </div>
              <Button asChild className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
                <Link to="/console/wallet">
                  <WalletIcon className="h-4 w-4 mr-2" />
                  去充值
                </Link>
              </Button>
            </div>
          ) : (
            <div className="rounded-lg bg-muted/50 border border-border px-3 py-2 flex items-center justify-between text-sm">
              <span className="text-muted-foreground inline-flex items-center gap-1.5">
                <WalletIcon className="h-4 w-4" />
                扣费后余额
              </span>
              <span className="font-semibold text-foreground">
                ¥{(balanceAfter ?? 0).toFixed(2)}
              </span>
            </div>
          )}

          {purchaseErr && !insufficient && (
            <div className="text-sm text-destructive">{purchaseErr}</div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={purchasing}>
            再想想
          </Button>
          {!insufficient && (
            <Button
              onClick={onConfirm}
              disabled={purchasing}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {purchasing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  扣费中
                </>
              ) : (
                `确认支付 ¥${planDef.price.toFixed(2)}`
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
