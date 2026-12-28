import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useState, useEffect } from "react"
import { authFetch, pb } from "@/lib/api"
import { getBasename } from "@/lib/pb"
import { toast } from "sonner"
import { CheckCircle2, Clock, Copy, MessageCircle, Smartphone } from "lucide-react"

const PRESETS = [20, 50, 100, 200, 500, 1000]

type Step = "amount" | "pay" | "done"
type Method = "wechat" | "alipay"

type PayConfig = {
  methods: Record<Method, { enabled: boolean; qr: string; payee: string; label: string }>
  notice: string
}

function assetUrl(p: string): string {
  const base = getBasename()
  if (!base || base === "/") return p
  return `${base.replace(/\/$/, "")}${p}`
}

export function ChargeDialog({ open, onOpenChange, onSuccess }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSuccess: () => void
}) {
  const [amount, setAmount] = useState(50)
  const [method, setMethod] = useState<Method>("wechat")
  const [step, setStep] = useState<Step>("amount")
  const [transactionNo, setTransactionNo] = useState("")
  const [contact, setContact] = useState("")
  const [remark, setRemark] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [config, setConfig] = useState<PayConfig | null>(null)

  useEffect(() => {
    if (!open) return
    let alive = true
    fetch(`${pb()}/api/payment/config`)
      .then((r) => r.json())
      .then((d) => { if (alive && d?.ok) setConfig(d) })
      .catch(() => {})
    return () => { alive = false }
  }, [open])

  useEffect(() => {
    if (open) {
      setStep("amount")
      setTransactionNo("")
      setContact("")
      setRemark("")
      setSubmitting(false)
    }
  }, [open])

  const cfg = config?.methods?.[method]
  const qrSrc = cfg?.qr ? assetUrl(cfg.qr) : ""
  const notice = config?.notice

  async function submitApplication() {
    if (!transactionNo.trim() && !remark.trim()) { toast.error("请填写转账单号或付款备注"); return }
    setSubmitting(true)
    try {
      const r = await authFetch(`${pb()}/api/payment/submit`, {
        method: "POST",
        body: JSON.stringify({
          amount,
          method,
          transaction_no: transactionNo.trim(),
          contact: contact.trim(),
          remark: remark.trim(),
        }),
      })
      const data = await r.json()
      if (!r.ok || !data.ok) throw new Error(data.message || "提交失败")
      setStep("done")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  function close() {
    onOpenChange(false)
    if (step === "done") onSuccess()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[calc(100%-2rem)] bg-background">
        <DialogHeader>
          <DialogTitle className="text-foreground text-lg font-bold">账户充值</DialogTitle>
        </DialogHeader>

        {step === "amount" && (
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-3 gap-2">
              {PRESETS.map((p) => (
                <button key={p} onClick={() => setAmount(p)}
                  className={`rounded-lg border py-3 text-sm font-medium transition ${amount === p ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}>
                  ¥{p}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">自定义</span>
              <Input type="number" min={0.01} step={0.01} value={amount}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                className="border-border bg-background" />
              <span className="text-sm text-muted-foreground">元</span>
            </div>

            <div className="space-y-2">
              <Label className="text-foreground text-sm font-semibold">支付方式</Label>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setMethod("wechat")}
                  className={`flex items-center justify-center gap-2 rounded-lg border py-3 text-sm font-medium transition ${method === "wechat" ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}>
                  <MessageCircle className="h-4 w-4" /> 微信
                </button>
                <button onClick={() => setMethod("alipay")}
                  className={`flex items-center justify-center gap-2 rounded-lg border py-3 text-sm font-medium transition ${method === "alipay" ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}>
                  <Smartphone className="h-4 w-4" /> 支付宝
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-dashed border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
              <p>1. 选择金额和支付方式后点「下一步」查看收款码</p>
              <p>2. 使用{method === "wechat" ? "微信" : "支付宝"}扫码付款 ¥{amount.toFixed(2)}（金额务必一致）</p>
              <p>3. 付款后填写转账单号提交，我确认到账后余额到账</p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={close}>取消</Button>
              <Button className="bg-primary hover:bg-primary/90 text-primary-foreground"
                disabled={amount < 0.01} onClick={() => setStep("pay")}>
                下一步 · 去支付 ¥{amount.toFixed(2)}
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "pay" && (
          <div className="space-y-4 py-2">
            <div className="text-center text-sm font-medium text-foreground">
              {method === "wechat" ? "微信" : "支付宝"}扫码支付 ¥{amount.toFixed(2)}
            </div>
            <div className="flex justify-center">
              <div className="p-3 bg-white rounded-xl border border-border shadow-sm">
                {qrSrc
                  ? <img src={qrSrc} alt={method === "wechat" ? "微信收款码" : "支付宝收款码"} className="h-64 w-64 object-contain" />
                  : <div className="h-64 w-64 flex items-center justify-center text-xs text-muted-foreground">收款码加载中…</div>}
              </div>
            </div>
            {cfg?.payee && (
              <div className="text-center text-xs text-muted-foreground">收款人：{cfg.payee}</div>
            )}
            <div className="rounded-lg bg-primary/10 border border-primary/20 p-3 text-sm text-primary flex items-center gap-2">
              <Copy className="h-4 w-4 shrink-0" />
              <span>请转账精确金额 <b>¥{amount.toFixed(2)}</b>，付款后填写下方转账单号</span>
            </div>
            <div className="space-y-2">
              <Label className="text-foreground text-sm font-semibold">转账单号（推荐填写）</Label>
              <Input className="border-border bg-background"
                placeholder={method === "wechat" ? "微信支付凭证里的交易单号" : "支付宝账单详情里的交易号"}
                value={transactionNo} onChange={(e) => setTransactionNo(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label className="text-foreground text-sm font-semibold">联系方式（选填）</Label>
              <Input className="border-border bg-background" placeholder="微信/手机号，方便核对异常时联系你"
                value={contact} onChange={(e) => setContact(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label className="text-foreground text-sm font-semibold">付款备注 / 付款时间（选填）</Label>
              <Input className="border-border bg-background" placeholder="例如：8:30 已付 / 昵称张三"
                value={remark} onChange={(e) => setRemark(e.target.value)} />
            </div>
            {notice && (
              <p className="text-xs text-muted-foreground leading-relaxed">{notice}</p>
            )}
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setStep("amount")}>返回改金额</Button>
              <Button className="bg-primary hover:bg-primary/90 text-primary-foreground"
                disabled={submitting} onClick={submitApplication}>
                {submitting ? "提交中..." : "我已付款 · 提交申请"}
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "done" && (
          <div className="py-6 text-center space-y-4">
            <div className="flex justify-center"><CheckCircle2 className="h-16 w-16 text-primary" /></div>
            <div>
              <div className="text-foreground font-bold text-lg">充值申请已提交</div>
              <div className="text-muted-foreground text-sm mt-1">¥{amount.toFixed(2)} · {method === "wechat" ? "微信" : "支付宝"}</div>
            </div>
            <div className="rounded-lg bg-muted/40 border border-border p-3 text-sm text-muted-foreground flex items-start gap-2 text-left">
              <Clock className="h-4 w-4 mt-0.5 shrink-0" />
              <span>我核对到账后会尽快为你充值（通常 1-10 分钟），可在「钱包 - 流水」查看状态，请保留支付凭证直到到账。</span>
            </div>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground w-full" onClick={close}>知道了</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
