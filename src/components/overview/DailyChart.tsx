import { Card } from "@/components/ui/card"
import type { DailyPoint, KindFilter } from "@/pages/Overview/useOverview"

type Props = {
  daily: DailyPoint[]
  maxDaily: number
  maxCost: number
  activeMetric: "count" | "cost"
  onChangeMetric: (m: "count" | "cost") => void
  kindFilter: KindFilter
  onChangeKind: (k: KindFilter) => void
  rangeTitle: string
}

const KIND_TABS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "text", label: "语言" },
  { key: "image", label: "图片" },
  { key: "video", label: "视频" },
]

export function DailyChart({ daily, maxDaily, maxCost, activeMetric, onChangeMetric, kindFilter, onChangeKind, rangeTitle }: Props) {
  const W = 560
  const H = 200
  const pad = { l: 36, r: 12, t: 16, b: 24 }
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const n = daily.length || 1
  const stepX = iw / Math.max(1, n - 1)

  function toXY(i: number, v: number) {
    const max = activeMetric === "count" ? maxDaily : maxCost
    const x = pad.l + i * stepX
    const y = pad.t + ih - (v / max) * ih
    return [x, y] as const
  }

  const path = daily.map((d, i) => {
    const v = activeMetric === "count" ? d.count : d.cost
    const [x, y] = toXY(i, v)
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`
  }).join(" ")

  // 近 1 天时只有一个数据点：不画连线与面积，仅保留数据点标注
  const areaPath = daily.length > 1
    ? `${path} L${pad.l + (n - 1) * stepX},${pad.t + ih} L${pad.l},${pad.t + ih} Z`
    : ""

  const yTicks = 4
  const ticks = Array.from({ length: yTicks + 1 }, (_, i) => {
    const frac = i / yTicks
    const v = (activeMetric === "count" ? maxDaily : maxCost) * frac
    const y = pad.t + ih - frac * ih
    return { v, y }
  })

  return (
    <Card className="rounded-2xl bg-card shadow-sm border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">调用趋势 · {rangeTitle}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">每日 0 点重置</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1">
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
              </button>
            ))}
          </div>
          <div className="flex items-center rounded-md bg-muted p-0.5 text-xs">
            <button
              className={`px-3 py-1 rounded ${activeMetric === "count" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"}`}
              onClick={() => onChangeMetric("count")}
            >次数</button>
            <button
              className={`px-3 py-1 rounded ${activeMetric === "cost" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"}`}
              onClick={() => onChangeMetric("cost")}
            >消费</button>
          </div>
        </div>
      </div>
      <div className="sm:hidden flex items-center gap-1 mb-2">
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
          </button>
        ))}
      </div>
      {kindFilter !== "all" && daily.every((d) => d.count === 0 && d.cost === 0) && (
        <p className="text-xs text-muted-foreground mb-1">该范围内该类模型还没有调用记录</p>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        <defs>
          <linearGradient id="dailyGrad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.35" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t.y}>
            <line x1={pad.l} x2={W - pad.r} y1={t.y} y2={t.y} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <text x={pad.l - 6} y={t.y + 3} fontSize="10" textAnchor="end" fill="hsl(var(--muted-foreground))">
              {activeMetric === "count" ? Math.round(t.v) : `¥${t.v.toFixed(1)}`}
            </text>
          </g>
        ))}
        {areaPath && <path d={areaPath} fill="url(#dailyGrad)" />}
        {daily.length > 1 && path && <path d={path} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {daily.map((d, i) => {
          const v = activeMetric === "count" ? d.count : d.cost
          const [x, y] = toXY(i, v)
          return <circle key={i} cx={x} cy={y} r={2.5} fill="hsl(var(--primary))" />
        })}
        {daily.length > 0 && [0, Math.floor((n - 1) / 2), n - 1]
          .filter((idx, i, a) => idx >= 0 && idx < n && a.indexOf(idx) === i)
          .map((idx) => {
            const [x] = toXY(idx, 0)
            const d = daily[idx]
            const label = `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8, 10))}`
            return (
              <text key={`x${idx}`} x={x} y={H - pad.b + 16} fontSize="10"
                textAnchor={idx === 0 ? "start" : idx === n - 1 ? "end" : "middle"}
                fill="hsl(var(--muted-foreground))">{label}</text>
            )
          })}
        {daily.length > 0 && (() => {
          const last = daily[daily.length - 1]
          const v = activeMetric === "count" ? last.count : last.cost
          const [lx, ly] = toXY(daily.length - 1, v)
          const label = activeMetric === "count" ? `${Math.round(v)} 次` : `¥${v.toFixed(2)}`
          return (
            <g>
              <circle cx={lx} cy={ly} r={4} fill="hsl(var(--primary))" />
              <circle cx={lx} cy={ly} r={8} fill="hsl(var(--primary))" opacity="0.2" />
              <text x={lx - 10} y={Math.max(12, ly - 8)} fontSize="11" fontWeight="600"
                textAnchor="end" fill="hsl(var(--primary))">{label}</text>
            </g>
          )
        })()}
      </svg>
    </Card>
  )
}
