import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Wallet, Activity, Receipt, TrendingUp, TrendingDown } from "lucide-react"

type Props = {
  balance: number
  rangeLabel: string
  rangeCalls: number
  rangeCost: number
  rangeDeltaPct: number | null
  monthCost: number
  monthDelta: number
  onRecharge: () => void
}

function yuan(n: number) { return `¥${n.toFixed(2)}` }

export function StatCards({ balance, rangeLabel, rangeCalls, rangeCost, rangeDeltaPct, monthCost, monthDelta, onRecharge }: Props) {
  const cards = [
    {
      icon: Wallet, title: "账户余额",
      value: yuan(balance),
      primary: true,
      extra: (
        <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground h-7 px-3" onClick={onRecharge}>充值</Button>
      ),
    },
    { icon: Activity, title: `${rangeLabel}调用`, value: `${rangeCalls} 次`, sub: "成功调用口径" },
    {
      icon: Receipt, title: `${rangeLabel}消费`, value: yuan(rangeCost),
      sub: rangeDeltaPct === null ? "按调用扣费" : `较上一周期 ${rangeDeltaPct >= 0 ? "+" : ""}${rangeDeltaPct.toFixed(1)}%`,
      subClass: rangeDeltaPct === null ? undefined : rangeDeltaPct >= 0 ? "text-destructive" : "text-primary",
    },
    {
      icon: monthDelta >= 0 ? TrendingUp : TrendingDown,
      title: "本月消费",
      value: yuan(monthCost),
      sub: `环比 ${monthDelta >= 0 ? "+" : ""}${monthDelta.toFixed(1)}%`,
      subClass: monthDelta >= 0 ? "text-destructive" : "text-primary",
    },
  ]
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4">
      {cards.map((c) => (
        <Card key={c.title} className={`relative overflow-hidden rounded-2xl p-5 shadow-sm border border-border ${c.primary ? "bg-gradient-to-br from-primary/10 via-card to-card" : "bg-card"}`}>
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <c.icon className={`h-4 w-4 ${c.primary ? "text-primary" : ""}`} />
                {c.title}
              </div>
              <div className={`mt-2 text-2xl font-bold ${c.primary ? "text-primary" : "text-foreground"}`}>{c.value}</div>
              {c.sub && <div className={`mt-1 text-xs ${c.subClass || "text-muted-foreground"}`}>{c.sub}</div>}
            </div>
            {c.extra}
          </div>
          <div className="pointer-events-none absolute -right-6 -bottom-6 h-20 w-20 rounded-full bg-primary/5 blur-2xl" />
        </Card>
      ))}
    </div>
  )
}
