import { Gauge, Info } from "lucide-react"
import type { MembershipStatus } from "@/pages/Membership/useMembership"

type Props = {
  membership: MembershipStatus | null
}

function Meter({
  label, value, limit, hint, icon,
}: { label: string; value: number; limit: number; hint?: string; icon: React.ReactNode }) {
  const safeLimit = limit > 0 ? limit : 0
  const pct = safeLimit > 0 ? Math.min(100, Math.round((value / safeLimit) * 100)) : 0
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            {icon}
          </span>
          {label}
        </div>
        <div className="text-sm font-bold text-foreground">
          {value} <span className="text-muted-foreground font-normal">/ {safeLimit}</span>
        </div>
      </div>
      <div className="mt-4 h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      {hint && (
        <p className="mt-3 text-xs text-muted-foreground inline-flex items-start gap-1.5">
          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          {hint}
        </p>
      )}
    </div>
  )
}

export function BenefitsMeter({ membership }: Props) {
  const concurrency = membership?.concurrency_limit ?? 0

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-foreground">权益用量</h2>
        <p className="text-sm text-muted-foreground mt-1">查看当前会员可用的实时并发额度。</p>
      </div>
      <div className="max-w-2xl">
        <Meter
          label="并发调用"
          value={0}
          limit={concurrency}
          hint={
            concurrency > 0
              ? `当前 0 / ${concurrency} 线，任务结束后自动释放`
              : "当前无会员权益，开通会员后获得并发额度"
          }
          icon={<Gauge className="h-4 w-4" />}
        />
      </div>
    </section>
  )
}
