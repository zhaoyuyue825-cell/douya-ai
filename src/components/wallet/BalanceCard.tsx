import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"

export function BalanceCard({ balance, onCharge }: { balance: number; onCharge: () => void }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-2xl shadow-primary/30 px-4 py-6 2xl:px-8 2xl:py-10">
      <div className="relative z-10 flex flex-col items-center justify-center gap-4 2xl:gap-6 py-2 2xl:py-4">
        <div className="text-lg 2xl:text-2xl font-medium text-primary-foreground/80 tracking-wide">账户余额</div>
        <div className="text-5xl 2xl:text-[120px] leading-none font-black tabular-nums tracking-tight">
          ¥{balance.toFixed(2)}
        </div>
        <Button
          size="lg"
          className="h-12 2xl:h-20 px-6 2xl:px-16 text-lg 2xl:text-4xl font-bold bg-primary-foreground text-primary hover:bg-primary-foreground/90 shadow-2xl shadow-black/30 rounded-2xl mt-2"
          onClick={onCharge}
        >
          <Plus className="h-5 2xl:h-10 w-5 2xl:w-10 mr-2 2xl:mr-3" />
          立即充值
        </Button>
      </div>
      <div className="absolute -right-20 -top-20 h-60 w-60 2xl:h-96 2xl:w-96 rounded-full bg-primary-foreground/10 blur-3xl" />
      <div className="absolute -left-10 -bottom-10 h-48 w-48 2xl:h-72 2xl:w-72 rounded-full bg-primary-foreground/15 blur-2xl" />
    </div>
  )
}
