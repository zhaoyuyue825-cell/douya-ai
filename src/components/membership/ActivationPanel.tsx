import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CheckCircle2, Copy, KeyRound, Loader2, Ticket } from "lucide-react"
import { PLAN_MAP, type PlanKey } from "@/pages/Membership/useMembership"

type Props = {
  latestCode: string
  latestTier: PlanKey | null
  activateCode: string
  onCodeChange: (v: string) => void
  activating: boolean
  activateErr: string
  activateOk: string
  inputRef: React.RefObject<HTMLInputElement | null>
  onActivate: () => void
  onDismissLatest: () => void
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {}
  try {
    const ta = document.createElement("textarea")
    ta.value = text
    ta.style.position = "fixed"
    ta.style.opacity = "0"
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function ActivationPanel({
  latestCode, latestTier, activateCode, onCodeChange,
  activating, activateErr, activateOk, inputRef, onActivate, onDismissLatest,
}: Props) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    if (!latestCode) return
    const ok = await copyText(latestCode)
    if (ok) {
      setCopied(true)
      toast.success("已复制")
      setTimeout(() => setCopied(false), 1500)
    } else {
      toast.error("复制失败，请手动选中复制")
    }
  }

  const plan = latestTier ? PLAN_MAP[latestTier] : null

  return (
    <section className="rounded-2xl bg-card shadow-md border border-border p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold text-foreground inline-flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            注册码激活
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            购买获得的注册码需要在此激活后才会开通会员；注册码仅你本人可使用，激活后作废。
          </p>
        </div>
      </div>

      {latestCode && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Ticket className="h-4 w-4" />
            购买成功，请复制下方注册码并激活
            {plan && <span className="text-muted-foreground font-normal">· {plan.name}</span>}
          </div>
          <div className="flex items-stretch gap-2 flex-wrap">
            <code className="flex-1 min-w-[200px] rounded-lg bg-background border border-primary/20 px-3 py-2.5 text-sm font-mono text-foreground break-all">
              {latestCode}
            </code>
            <Button
              type="button"
              variant="outline"
              onClick={handleCopy}
              className="border-primary/40 text-primary hover:bg-primary/10"
            >
              {copied ? <CheckCircle2 className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
              {copied ? "已复制" : "复制"}
            </Button>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onDismissLatest}>
              我已记下
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground">输入注册码</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            ref={inputRef}
            value={activateCode}
            onChange={(e) => onCodeChange(e.target.value)}
            placeholder="粘贴或输入注册码"
            className="flex-1 font-mono bg-background"
            autoComplete="off"
            spellCheck={false}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !activating) onActivate()
            }}
          />
          <Button
            onClick={onActivate}
            disabled={activating || !activateCode.trim()}
            className="bg-primary hover:bg-primary/90 text-primary-foreground sm:min-w-[120px]"
          >
            {activating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                激活中
              </>
            ) : (
              "立即激活"
            )}
          </Button>
        </div>
        {activateErr && (
          <p className="text-sm text-destructive mt-1">{activateErr}</p>
        )}
        {activateOk && (
          <p className="text-sm text-primary mt-1 inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {activateOk}
          </p>
        )}
      </div>
    </section>
  )
}
