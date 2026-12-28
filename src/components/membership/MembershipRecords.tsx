import { BadgeCheck, Clock, Receipt, Ticket } from "lucide-react"
import type { MembershipRecord } from "@/pages/Membership/useMembership"

type Props = {
  records: MembershipRecord[]
}

function formatDate(iso?: string): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function MembershipRecords({ records }: Props) {
  return (
    <section className="rounded-2xl bg-card shadow-md border border-border p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold text-foreground inline-flex items-center gap-2">
          <Receipt className="h-5 w-5 text-primary" />
          购买与激活记录
        </h2>
        <span className="text-xs text-muted-foreground">账号下的历史记录会持续保留</span>
      </div>

      {records.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 py-10 text-center">
          <Ticket className="h-8 w-8 mx-auto text-muted-foreground/60" />
          <p className="mt-2 text-sm text-muted-foreground">还没有购买记录，选择上方套餐开通会员吧。</p>
        </div>
      ) : (
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="font-medium px-2 py-2.5">套餐</th>
                <th className="font-medium px-2 py-2.5">金额</th>
                <th className="font-medium px-2 py-2.5">注册码</th>
                <th className="font-medium px-2 py-2.5">购买时间</th>
                <th className="font-medium px-2 py-2.5">激活时间</th>
                <th className="font-medium px-2 py-2.5 text-right">状态</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="px-2 py-3 font-medium text-foreground">{r.planName}</td>
                  <td className="px-2 py-3 text-foreground">¥{r.price.toFixed(2)}</td>
                  <td className="px-2 py-3 font-mono text-xs text-muted-foreground">{r.codeMasked}</td>
                  <td className="px-2 py-3 text-muted-foreground whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDate(r.purchasedAt)}
                    </span>
                  </td>
                  <td className="px-2 py-3 text-muted-foreground whitespace-nowrap">{formatDate(r.activatedAt)}</td>
                  <td className="px-2 py-3 text-right">
                    {r.status === "activated" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-xs font-semibold ring-1 ring-primary/20">
                        <BadgeCheck className="h-3 w-3" />
                        已激活
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted text-muted-foreground px-2.5 py-0.5 text-xs">
                        未激活
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
