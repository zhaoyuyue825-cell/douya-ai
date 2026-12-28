import { PlanCard } from "./PlanCard"
import { PLANS, type MembershipTier, type PlanKey } from "@/pages/Membership/useMembership"

type Props = {
  currentTier: MembershipTier | null
  buyingTier: PlanKey | null
  onBuy: (tier: PlanKey) => void
}

// 现在只有黄金一档；历史白金/钻石会员在权益上已等同于黄金
const PAID_TIERS: MembershipTier[] = ["gold", "platinum", "diamond"]

export function PlanGrid({ currentTier, buyingTier, onBuy }: Props) {
  const isCurrent = currentTier !== null && PAID_TIERS.includes(currentTier)
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-bold text-foreground">会员权益</h2>
          <p className="text-sm text-muted-foreground mt-1">购买后自动激活生效；同档续费自动顺延一个月。</p>
        </div>
      </div>
      <div className="flex justify-center">
        {PLANS.map((plan) => (
          <div key={plan.tier} className="w-full max-w-sm">
            <PlanCard
              plan={plan}
              recommended
              isCurrent={isCurrent}
              buying={buyingTier === plan.tier}
              onBuy={onBuy}
            />
          </div>
        ))}
      </div>
    </section>
  )
}
