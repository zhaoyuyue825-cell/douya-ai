import { Card } from "@/components/ui/card"
import type { KindFilter, ModelDist } from "@/pages/Overview/useOverview"

type Props = {
  modelDist: ModelDist[]
  kindFilter: KindFilter
  onChangeKind: (k: KindFilter) => void
  kindTotals: Record<KindFilter, { count: number; cost: number }>
  rangeTitle: string
}

const KIND_TABS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "text", label: "语言" },
  { key: "image", label: "图片" },
  { key: "video", label: "视频" },
]

// 用 conic-gradient 画饼图 (纯 CSS)
export function ModelPieChart({ modelDist, kindFilter, onChangeKind, kindTotals, rangeTitle }: Props) {
  const colors = [
    "hsl(var(--primary))",
    "hsl(var(--primary) / 0.7)",
    "hsl(var(--primary) / 0.5)",
    "hsl(var(--primary) / 0.35)",
    "hsl(var(--secondary))",
    "hsl(var(--muted))",
    "hsl(var(--accent))",
  ]
  // 占比按当前筛选结果重新计算（「语言/图片/视频」页签下按该类型内部占比）
  const sum = Math.max(1, modelDist.reduce((a, b) => a + b.count, 0))
  let acc = 0
  const stops = modelDist.map((m, i) => {
    const start = acc
    acc += (m.count / sum) * 100
    return `${colors[i % colors.length]} ${start}% ${acc}%`
  })
  const bg = modelDist.length
    ? `conic-gradient(${stops.join(", ")})`
    : `conic-gradient(hsl(var(--muted)) 0 100%)`

  return (
    <Card className="rounded-2xl bg-card shadow-sm border border-border p-5">
      <div className="mb-3">
        <h3 className="text-base font-semibold text-foreground">模型调用占比 · {rangeTitle}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {KIND_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => onChangeKind(t.key)}
              className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                kindFilter === t.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              {t.label}
              {kindTotals[t.key].count > 0 && (
                <span className={`ml-1 tabular-nums ${kindFilter === t.key ? "text-primary-foreground/80" : "text-muted-foreground/70"}`}>
                  {kindTotals[t.key].count}
                </span>
              )}
            </button>
          ))}
        </div>
        {kindTotals[kindFilter].cost > 0 && (
          <p className="text-xs text-muted-foreground mt-1.5">
            该范围消费 ¥{kindTotals[kindFilter].cost.toFixed(2)}
          </p>
        )}
      </div>
      <div className="flex items-center gap-6">
        <div className="relative shrink-0">
          <div
            className="h-40 w-40 rounded-full shadow-inner"
            style={{ background: bg }}
          />
          <div className="absolute inset-6 rounded-full bg-card flex flex-col items-center justify-center border border-dashed border-border">
            <div className="text-xs text-muted-foreground">总调用</div>
            <div className="text-xl font-bold text-foreground">
              {modelDist.reduce((a, b) => a + b.count, 0)}
            </div>
          </div>
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          {modelDist.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {kindFilter === "all" ? "该范围内还没有调用" : "该范围内还没有该类模型的调用"}
            </p>
          )}
          {modelDist.slice(0, 6).map((m, i) => (
            <div key={m.model} className="flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: colors[i % colors.length] }} />
              <span className="flex-1 truncate text-foreground">{m.cn}</span>
              <span className="text-muted-foreground tabular-nums">{Math.round((m.count / sum) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
