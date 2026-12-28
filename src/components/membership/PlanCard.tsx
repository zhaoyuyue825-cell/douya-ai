import { Check, Crown, Loader2, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PlanDef } from "@/pages/Membership/useMembership"

type Props = {
  plan: PlanDef
  recommended?: boolean
  isCurrent?: boolean
  buying?: boolean
  onBuy: (tier: PlanDef["tier"]) => void
}

export function PlanCard({ plan, recommended, isCurrent, buying, onBuy }: Props) {
  return (
    <div
      className={[
        "relative flex h-full flex-col rounded-2xl bg-card shadow-md border p-6 transition-all duration-300",
        recommended
          ? "ring-2 ring-primary border-primary/40 shadow-lg shadow-primary/10 lg:-translate-y-2"
          : "border-border hover:shadow-lg hover:-translate-y-0.5",
      ].join(" ")}
    >
      {recommended && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-md shadow-primary/30">
            <Sparkles className="h-3 w-3" />
            推荐
          </span>
        </div>
      )}

      <div className="shrink-0 min-h-[4.5rem]">
        <div className="flex items-center gap-2">
          <div className={[
            "h-9 w-9 rounded-lg flex items-center justify-center",
            recommended ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary",
          ].join(" ")}>
            <Crown className="h-5 w-5" />
          </div>
          <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{plan.tagline}</p>
      </div>

      <div className="mt-5 flex items-baseline gap-1 shrink-0">
        <span className="text-4xl font-bold text-foreground">¥{plan.price}</span>
        <span className="text-sm text-muted-foreground">/ 月</span>
      </div>

      <ul className="mt-5 flex-1 space-y-2.5 text-sm">
        {plan.perks.map((perk) => (
          <li key={perk} className="flex items-start gap-2 text-foreground/90">
            <Check className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
            <span>{perk}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 shrink-0">
        {isCurrent ? (
          <Button variant="outline" disabled className="w-full">
            当前套餐
          </Button>
        ) : (
          <Button
            onClick={() => onBuy(plan.tier)}
            disabled={buying}
            className={[
              "w-full",
              recommended
                ? "bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20"
                : "",
            ].join(" ")}
            variant={recommended ? "default" : "outline"}
          >
            {buying ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                处理中
              </>
            ) : (
              "立即开通"
            )}
          </Button>
        )}
      </div>
    </div>
  )
}
