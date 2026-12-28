import { Copy, Image as ImageIcon, Video, MessageSquare, Sparkles, Zap, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { ModelInfo } from "@/lib/api"
import { kindLabel, resolveSubKind, subKindLabel } from "@/lib/modelCategory"

export type Tier = "主力档" | "性价比" | "低价档" | null

const TIER_STYLE: Record<Exclude<Tier, null>, { className: string; icon: typeof Sparkles }> = {
  "主力档": { className: "bg-primary/15 text-primary ring-1 ring-primary/30", icon: Sparkles },
  "性价比": { className: "bg-secondary text-secondary-foreground ring-1 ring-border", icon: Zap },
  "低价档": { className: "bg-accent text-accent-foreground ring-1 ring-border", icon: Wallet },
}

export function ModelCard({ model, cnName, sell, tier, onCopy }: {
  model: ModelInfo
  cnName: string
  sell: number
  tier: Tier
  onCopy: (slug: string, label: string) => void
}) {
  const isVideo = model.kind === "video"
  const isText = model.kind === "text"
  const tierStyle = tier ? TIER_STYLE[tier] : null
  const TierIcon = tierStyle?.icon
  const sub = resolveSubKind(model)
  // 语音合成货号（billing.unit=character）子标签固定显示「语音」，其余按子类型映射
  const subLabel = model.billing?.unit === "character" ? "语音" : subKindLabel(sub)
  // 单价单位：严格按上游真实计费方式显示。
  // call=按次（视频为整条一口价，与时长无关）；second=按秒；token=按百万 Token。
  // 语言模型对外统一「元/百万 Token」（与上游报价同口径，避免记错 1000 倍）：
  // 接口 price 仍是元/千token，展示 ×1000 只在这里做一处。
  // 注意：不能默认视频=秒——贰春系视频多为按条计费（billing.unit=call）。
  const unit = (() => {
    const u = model.billing?.unit
    if (u === "second") return "秒"
    if (u === "character") return "千字符"
    if (u === "token") return "百万 Token"
    if (u === "call") return isVideo ? "条" : isText ? "百万 Token" : "张"
    if (isText) return "百万 Token"
    if (isVideo) return "条"
    return "张"
  })()
  const perTok = unit === "百万 Token"
  // 按条计费的视频补一句口径说明，避免与按秒模型混淆
  const unitNote = isVideo && model.billing?.unit === "call" ? "（不限时长一口价）" : ""
  // 低价模型两位小数会显示成 ¥0.00，低于 0.1 时自动多显示两位
  const fmtPrice = (v: number) => (v < 0.0001 ? v.toFixed(6) : v < 0.1 ? v.toFixed(4) : v.toFixed(2))
  const priceText = fmtPrice(perTok ? sell * 1000 : sell)
  // 语言模型输出单价（后端 out_price，元/千token）：有值时与输入价并排展示
  const textOut = isText && perTok && Number(model.out_price) > 0 ? fmtPrice((model.out_price as number) * 1000) : ""
  // 分档一口价模型：展示「¥起步–¥最高 / 张 起」，避免单一低价误导（后端仅在档位有价差时下发）
  const tierMax = Number(model.billing?.tier_max) || 0
  const isTiered = !!model.billing?.tiered && tierMax > sell + 0.000001
  return (
    <Card className={cn(
      "group overflow-hidden border-border bg-card hover:shadow-lg hover:border-primary/40 transition-all duration-300 hover:-translate-y-0.5",
      tier === "主力档" && "ring-1 ring-primary/20"
    )}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-foreground truncate">{cnName}</h3>
              {tierStyle && TierIcon && (
                <Badge variant="secondary" className={cn("text-[10px] px-1.5 py-0 h-5", tierStyle.className)}>
                  <TierIcon className="h-3 w-3 mr-0.5" />
                  {tier}
                </Badge>
              )}
              <Badge variant="secondary" className={isVideo ? "bg-primary/15 text-primary" : isText ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground"}>
                {isVideo ? <Video className="h-3 w-3 mr-1" /> : isText ? <MessageSquare className="h-3 w-3 mr-1" /> : <ImageIcon className="h-3 w-3 mr-1" />}
                {kindLabel(model.kind)}
              </Badge>
              {subLabel && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 text-muted-foreground border-border">
                  {subLabel}
                </Badge>
              )}
            </div>
            <div className="mt-1 text-xs font-mono text-muted-foreground truncate" title={model.id}>
              {model.id}
            </div>
          </div>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={() => onCopy(model.id, "模型 ID ")}
            title="复制模型 ID"
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-bold text-primary text-2xl">
            {sell > 0 ? (
              <>
                ¥{priceText}
                {textOut ? <span className="text-lg"> / ¥{textOut}</span> : null}
                {isTiered ? <span className="text-lg"> – ¥{fmtPrice(tierMax)}</span> : null}
              </>
            ) : (
              `¥${priceText}`
            )}
          </span>
          <span className="text-xs text-muted-foreground">
            / {unit}{model.billing?.unit === "second" || isTiered ? " 起" : ""}{unitNote}{textOut ? "（前输入 / 后输出）" : ""}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
