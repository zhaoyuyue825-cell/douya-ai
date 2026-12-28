import { Copy, Image as ImageIcon, Video, MessageSquare, Sparkles, Zap, Wallet, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { ModelInfo } from "@/lib/api"
import { kindLabel, resolveSubKind, subKindLabel } from "@/lib/modelCategory"
import { getLecModelSpec } from "@/lib/lecModelCatalog"

export type Tier = "主力档" | "性价比" | "低价档" | null

const TIER_STYLE: Record<Exclude<Tier, null>, { className: string; icon: typeof Sparkles }> = {
  "主力档": { className: "bg-primary/15 text-primary ring-1 ring-primary/30", icon: Sparkles },
  "性价比": { className: "bg-secondary text-secondary-foreground ring-1 ring-border", icon: Zap },
  "低价档": { className: "bg-accent text-accent-foreground ring-1 ring-border", icon: Wallet },
}

export function ModelCard({ model, cnName, sell, tier, onCopy, onSelect }: {
  model: ModelInfo
  cnName: string
  sell: number
  tier: Tier
  onCopy: (slug: string, label: string) => void
  onSelect?: (model: ModelInfo, cnName: string, sell: number) => void
}) {
  const isVideo = model.kind === "video"
  const isText = model.kind === "text"
  const tierStyle = tier ? TIER_STYLE[tier] : null
  const TierIcon = tierStyle?.icon
  const sub = resolveSubKind(model)
  const subLabel = model.billing?.unit === "character" ? "语音" : subKindLabel(sub)
  const lecSpec = getLecModelSpec(model.id)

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
  const unitNote = isVideo && model.billing?.unit === "call" ? "（一口价）" : ""
  const fmtPrice = (v: number) => (v < 0.0001 ? v.toFixed(6) : v < 0.1 ? v.toFixed(4) : v.toFixed(2))
  const priceText = fmtPrice(perTok ? sell * 1000 : sell)
  const textOut = isText && perTok && Number(model.out_price) > 0 ? fmtPrice((model.out_price as number) * 1000) : ""
  const tierMax = Number(model.billing?.tier_max) || 0
  const isTiered = !!model.billing?.tiered && tierMax > sell + 0.000001

  return (
    <Card
      onClick={() => onSelect?.(model, cnName, sell)}
      className={cn(
        "group overflow-hidden border-border bg-card hover:shadow-lg hover:border-primary/40 transition-all duration-300 hover:-translate-y-0.5 cursor-pointer flex flex-col",
        tier === "主力档" && "ring-1 ring-primary/20"
      )}
    >
      <CardContent className="p-5 flex-1 flex flex-col justify-between">
        <div>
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
              onClick={(e) => {
                e.stopPropagation()
                onCopy(model.id, "模型 ID ")
              }}
              title="复制模型 ID"
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>

          {lecSpec?.summary && (
            <p className="mt-2.5 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
              {lecSpec.summary}
            </p>
          )}

          {/* 仿 Lec API 分规格价格胶囊 */}
          {lecSpec?.pills && lecSpec.pills.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {lecSpec.pills.map((pill) => (
                <span
                  key={pill.label}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px]"
                >
                  <span className="text-muted-foreground">{pill.label}</span>
                  <span className="font-semibold text-foreground">{pill.price}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-border/50 flex items-end justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-bold text-primary text-xl">
              {sell > 0 ? (
                <>
                  ¥{priceText}
                  {textOut ? <span className="text-base"> / ¥{textOut}</span> : null}
                  {isTiered ? <span className="text-base"> – ¥{fmtPrice(tierMax)}</span> : null}
                </>
              ) : (
                `¥${priceText}`
              )}
            </span>
            <span className="text-[11px] text-muted-foreground">
              / {unit}{model.billing?.unit === "second" || isTiered ? " 起" : ""}{unitNote}{textOut ? "（入/出）" : ""}
            </span>
          </div>
          <span className="inline-flex items-center text-xs text-primary font-medium shrink-0 group-hover:translate-x-0.5 transition-transform">
            价格与 API <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
