import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, Wallet } from "lucide-react"
import type { ApiKeyItem } from "@/lib/api"

export function RenewDialog({
  open,
  item,
  balance,
  onOpenChange,
  onConfirm,
}: {
  open: boolean
  item: ApiKeyItem | null
  balance: number | null
  onOpenChange: (v: boolean) => void
  onConfirm: (amount: number) => Promise<void>
}) {
  const [amount, setAmount] = useState<string>("10")
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState("")

  useEffect(() => {
    if (open) {
      setAmount("10")
      setErr("")
      setSubmitting(false)
    }
  }, [open, item?.id])

  const amt = Math.round((Number(amount) || 0) * 100) / 100
  const currentCap = item ? item.total_quota || 0 : 0
  // 若当前无上限（0），则上调后上限直接等于 amt；否则在当前上限上加 amt
  const afterCap = Math.round(((currentCap > 0 ? currentCap : 0) + amt) * 100) / 100
  const presets = [10, 50, 100, 500]

  async function submit() {
    setErr("")
    if (!(amt > 0)) {
      setErr("请输入大于 0 的金额")
      return
    }
    setSubmitting(true)
    try {
      await onConfirm(amt)
      onOpenChange(false)
    } catch (e) {
      setErr(e instanceof Error ? e.message : "调整失败")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[calc(100%-2rem)] bg-background">
        <DialogHeader>
          <DialogTitle className="text-foreground text-xl font-bold">调高消费上限</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-1">
            <div className="text-sm text-muted-foreground">令牌</div>
            <div className="text-foreground font-semibold">{item?.display_name || "—"}</div>
            <div className="text-xs text-muted-foreground font-mono">{item?.key_prefix}</div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3">
            <Wallet className="h-4 w-4 text-primary" />
            <div className="text-sm">
              <span className="text-muted-foreground">账户可用余额：</span>
              <span className="text-foreground font-semibold">
                ¥{(balance ?? 0).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-foreground text-sm font-semibold">上调金额 (元)</Label>
            <Input
              type="number"
              min={0.01}
              step="0.01"
              inputMode="decimal"
              className="border-border bg-background text-foreground text-lg"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={submitting}
            />
            <div className="flex gap-2">
              {presets.map((p) => (
                <Button
                  key={p}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setAmount(String(p))}
                  disabled={submitting}
                >
                  ¥{p}
                </Button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">当前消费上限</span>
              <span className="text-foreground">{currentCap > 0 ? "¥" + currentCap.toFixed(2) : "不限（跟随钱包）"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">本次上调</span>
              <span className="text-primary font-semibold">+¥{amt.toFixed(2)}</span>
            </div>
            <div className="border-t border-border pt-2 flex justify-between">
              <span className="text-foreground font-semibold">上调后上限</span>
              <span className="text-foreground font-bold">¥{afterCap.toFixed(2)}</span>
            </div>
          </div>

          {err && <div className="text-sm text-destructive">{err}</div>}
          <p className="text-xs text-muted-foreground">
            这里只是调高这个密钥的累计消费上限，调用费用仍在使用时从钱包余额实时扣除，不会在此刻额外扣款。上限不能超过当前钱包余额。
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            取消
          </Button>
          <Button
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={submit}
            disabled={submitting}
          >
            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            确认上调
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
