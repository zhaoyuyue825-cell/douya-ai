import { Card } from "@/components/ui/card"
import { TrendingUp, Receipt, CalendarRange } from "lucide-react"
import type { WalletSummary } from "@/lib/api"

export function StatCards({ s }: { s: WalletSummary }) {
  const cards = [
    { icon: TrendingUp, label: "累计充值", value: `¥${s.total_charge.toFixed(2)}` },
    { icon: Receipt, label: "累计消费", value: `¥${s.total_consume.toFixed(2)}` },
    { icon: CalendarRange, label: "本月消费", value: `¥${s.month_consume.toFixed(2)}`, sub: `${s.month_count} 次调用` },
  ]
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {cards.map((c) => (
        <Card key={c.label} className="rounded-2xl p-5 bg-card shadow-sm border border-border">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <c.icon className="h-4 w-4" />{c.label}
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground tabular-nums">{c.value}</div>
          {c.sub && <div className="mt-1 text-xs text-muted-foreground">{c.sub}</div>}
        </Card>
      ))}
    </div>
  )
}
