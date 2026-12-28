import type { useOverview } from "./useOverview"
import { StatCards } from "@/components/overview/StatCards"
import { DailyChart } from "@/components/overview/DailyChart"
import { ModelPieChart } from "@/components/overview/ModelPieChart"
import { RecentLogsTable } from "@/components/overview/RecentLogsTable"
import { QuickStartCard } from "@/components/overview/QuickStartCard"
import { ChargeDialog } from "@/components/overview/ChargeDialog"
import { Toaster, toast } from "sonner"
import { Download, SlidersHorizontal } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Checkbox } from "@/components/ui/checkbox"
import type { FlowCol } from "./useOverview"
import { useEffect, useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"

const RANGE_TABS: { key: 1 | 7 | 14 | 30; label: string }[] = [
  { key: 1, label: "最近1天" },
  { key: 7, label: "最近7天" },
  { key: 14, label: "最近14天" },
  { key: 30, label: "最近30天" },
]

const FLOW_COL_LABELS: { key: FlowCol; label: string }[] = [
  { key: "time", label: "调用时间" },
  { key: "model", label: "模型" },
  { key: "status", label: "状态" },
  { key: "cost", label: "消费金额" },
  { key: "duration", label: "耗时" },
  { key: "key", label: "使用的密钥" },
]

function todayYmd(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// 自定义模式的快捷区间（均落在最近 30 天数据窗口内；本月区间超窗时不提供）
function weekStartYmd() {
  const d = new Date()
  const dow = (d.getDay() + 6) % 7 // 周一=0
  d.setDate(d.getDate() - dow)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
function monthStartYmd() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-01`
}

export function OverviewPage(p: ReturnType<typeof useOverview>) {
  const [chargeOpen, setChargeOpen] = useState(false)

  useEffect(() => {
    if (p.errMsg) toast.error(p.errMsg)
  }, [p.errMsg])

  const s = p.stats
  const rangeLabel = p.rangeTitle
  const minDate = todayYmd(-29)
  const maxDate = todayYmd(0)
  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card shadow-md border border-border p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <span className="h-2 w-2 rounded-full bg-primary" />
              <h1 className="text-2xl font-bold text-foreground">数据看板</h1>
            </div>
            <p className="text-sm text-muted-foreground">
              调用量、消费、余额与模型分布一览
              {p.lastRefresh > 0 && (
                <span className="ml-2 text-xs">
                  · 每分钟自动刷新 · 更新于{" "}
                  {new Date(p.lastRefresh).toTimeString().slice(0, 5)}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 self-start sm:self-auto sm:items-end">
            <div className="flex items-center gap-2">
            <div
              className="flex items-center rounded-lg bg-muted p-0.5 text-xs"
              role="tablist"
              aria-label="统计时间范围"
            >
              {RANGE_TABS.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  role="tab"
                  aria-selected={!p.customRange && p.rangeDays === r.key}
                  onClick={() => p.pickPreset(r.key)}
                  className={`px-2.5 py-1.5 rounded-md transition-colors ${
                    !p.customRange && p.rangeDays === r.key
                      ? "bg-primary text-primary-foreground shadow"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r.label}
                </button>
              ))}
              <button
                type="button"
                role="tab"
                aria-selected={p.customRange !== null}
                onClick={p.openCustom}
                className={`px-2.5 py-1.5 rounded-md transition-colors ${
                  p.customRange
                    ? "bg-primary text-primary-foreground shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                自定义
              </button>
            </div>
            <button
              type="button"
              onClick={p.exportCsv}
              disabled={p.loading || !s || p.exporting}
              title="按当前范围与筛选导出 CSV（含逐笔流水）"
              className="flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:opacity-50"
            >
              <Download className={`h-3.5 w-3.5 ${p.exporting ? "animate-pulse" : ""}`} />
              {p.exporting ? "导出中…" : "导出"}
            </button>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="选择流水导出字段"
                  title="选择流水导出字段"
                  className="flex h-[26px] w-[26px] items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-52 p-3">
                <p className="mb-2 text-xs font-medium text-foreground">流水导出包含字段</p>
                <div className="space-y-2">
                  {FLOW_COL_LABELS.map((c) => (
                    <label key={c.key} className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                      <Checkbox
                        checked={p.exportCols.includes(c.key)}
                        onCheckedChange={(v) => { if (v !== p.exportCols.includes(c.key)) p.toggleExportCol(c.key) }}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-[11px] leading-4 text-muted-foreground/80">
                  每日与模型汇总始终包含；勾选会自动记住
                </p>
              </PopoverContent>
            </Popover>
            </div>
            {p.customRange && (
              <div className="flex flex-wrap items-center justify-end gap-1.5 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => p.setCustomBounds(weekStartYmd(), maxDate)}
                  className="rounded-md border border-border bg-card px-2 py-1 transition-colors hover:border-primary/50 hover:text-foreground"
                >
                  本周
                </button>
                <button
                  type="button"
                  disabled={monthStartYmd() < minDate}
                  onClick={() => p.setCustomBounds(monthStartYmd(), maxDate)}
                  className="rounded-md border border-border bg-card px-2 py-1 transition-colors hover:border-primary/50 hover:text-foreground disabled:opacity-40"
                >
                  本月
                </button>
                <span className="mx-0.5 h-4 w-px bg-border" />
                <input
                  type="date"
                  value={p.customRange.start}
                  min={minDate}
                  max={p.customRange.end}
                  onChange={(ev) => p.setCustomBounds(ev.target.value, p.customRange!.end)}
                  className="rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground"
                  aria-label="开始日期"
                />
                <span>至</span>
                <input
                  type="date"
                  value={p.customRange.end}
                  min={p.customRange.start}
                  max={maxDate}
                  onChange={(ev) => p.setCustomBounds(p.customRange!.start, ev.target.value)}
                  className="rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground"
                  aria-label="结束日期"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {p.loading || !s ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : (
        <StatCards
          balance={s.balance}
          rangeLabel={rangeLabel}
          rangeCalls={p.rangeCalls}
          rangeCost={p.rangeCost}
          rangeDeltaPct={p.rangeDeltaPct}
          monthCost={s.month_cost}
          monthDelta={s.month_delta_pct}
          onRecharge={() => setChargeOpen(true)}
        />
      )}

      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-5">
        <div className="2xl:col-span-2">
          {p.loading || !s ? (
            <div className="rounded-2xl border border-border h-[280px] flex items-center justify-center">
              <Skeleton className="h-[220px] w-full" />
            </div>
          ) : (
            <DailyChart
              daily={p.daily}
              maxDaily={p.maxDaily}
              maxCost={p.maxCost}
              activeMetric={p.activeMetric}
              onChangeMetric={p.setActiveMetric}
              kindFilter={p.kindFilter}
              onChangeKind={p.setKindFilter}
              rangeTitle={p.rangeTitle}
            />
          )}
        </div>
        <div>
          {p.loading || !s ? (
            <Skeleton className="h-[280px] rounded-2xl" />
          ) : (
            <ModelPieChart
              modelDist={p.modelDist}
              kindFilter={p.kindFilter}
              onChangeKind={p.setKindFilter}
              kindTotals={p.kindTotals}
              rangeTitle={p.rangeTitle}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-5">
        <div className="2xl:col-span-2">
          {p.loading || !s ? (
            <Skeleton className="h-[360px] rounded-2xl" />
          ) : (
            <RecentLogsTable logs={s.recent_logs || []} kindOf={p.kindOf} />
          )}
        </div>
        <div>
          <QuickStartCard />
        </div>
      </div>

      <ChargeDialog open={chargeOpen} onOpenChange={setChargeOpen} onSuccess={p.load} />
      <Toaster position="top-center" richColors />
    </div>
  )
}
