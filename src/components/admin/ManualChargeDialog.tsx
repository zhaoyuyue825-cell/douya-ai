import { useState } from "react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Search, Loader2, Wallet, User, Check } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { getPocketBaseUrl } from "@/lib/vibexPath"

type LookupUser = {
  id: string
  username: string
  email: string
  balance: number
  created?: string
}

export function ManualChargeDialog(props: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onCharge: (uid: string, delta: number, reason: string) => Promise<void>
  adminPwd: string
}) {
  const { open, onOpenChange, onCharge, adminPwd } = props
  const [kw, setKw] = useState("")
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<LookupUser[]>([])
  const [selected, setSelected] = useState<LookupUser | null>(null)
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("手动充值")
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState("")

  async function doSearch() {
    const q = kw.trim()
    if (!q) return
    setSearching(true)
    setErr("")
    setSelected(null)
    try {
      const res = await fetch(`${getPocketBaseUrl()}/api/admin/users/lookup?kw=${encodeURIComponent(q)}`, {
        headers: { "x-admin-password": adminPwd },
      })
      const j = await res.json()
      if (!res.ok) throw new Error(j.message || "查询失败")
      setResults(j.items || [])
    } catch (e) {
      setErr((e as Error).message)
      setResults([])
    } finally {
      setSearching(false)
    }
  }

  async function doSubmit() {
    if (!selected) { setErr("请先选择用户"); return }
    const n = Number(amount)
    if (!n || isNaN(n) || n === 0) { setErr("请填写金额（正数为充值，负数为扣款）"); return }
    setSubmitting(true)
    setErr("")
    try {
      await onCharge(selected.id, n, reason || (n > 0 ? "手动充值" : "手动扣款"))
      setAmount("")
      setKw("")
      setResults([])
      setSelected(null)
      onOpenChange(false)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wallet className="w-5 h-5 text-primary" />手动充值 / 扣款</DialogTitle>
          <DialogDescription>按用户名或邮箱查找账号后调整余额，正数为加钱，负数为扣钱。</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>搜索用户</Label>
            <div className="flex gap-2">
              <Input
                placeholder="输入用户名或邮箱"
                value={kw}
                onChange={(e) => setKw(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && doSearch()}
              />
              <Button onClick={doSearch} disabled={searching} className="shrink-0 bg-primary text-primary-foreground">
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </Button>
            </div>
          </div>

          {results.length > 0 && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto rounded-md border border-border/60 bg-muted/30 p-1">
              {results.map((u) => {
                const isSel = selected?.id === u.id
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelected(u)}
                    className={`w-full text-left flex items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors ${isSel ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-muted"}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="font-medium text-sm truncate">{u.username}</span>
                        {isSel && <Check className="w-3.5 h-3.5 text-primary" />}
                      </div>
                      <div className="text-xs text-muted-foreground truncate pl-5">{u.email}</div>
                    </div>
                    <Badge variant="secondary" className="text-xs">¥{u.balance.toFixed(2)}</Badge>
                  </button>
                )
              })}
            </div>
          )}

          {selected && (
            <div className="space-y-3 rounded-lg bg-primary/5 border border-primary/20 p-3">
              <div className="text-xs text-muted-foreground">已选用户</div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm">{selected.username}</div>
                  <div className="text-xs text-muted-foreground">{selected.email}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">当前余额</div>
                  <div className="text-lg font-bold text-primary">¥{selected.balance.toFixed(2)}</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amt">调整金额（元）</Label>
                <Input
                  id="amt"
                  type="number"
                  step="0.01"
                  placeholder="如 100 充值，或 -50 扣款"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rsn">备注</Label>
                <Input id="rsn" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="如：手工充值、补偿、退款" />
              </div>
            </div>
          )}

          {err && <div className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2 border border-destructive/30">{err}</div>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>取消</Button>
          <Button
            onClick={doSubmit}
            disabled={submitting || !selected}
            className="bg-primary text-primary-foreground"
          >
            {submitting && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}确认
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
