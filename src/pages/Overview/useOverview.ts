import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  fetchStats,
  fetchPublicModels,
  listLogs,
  type StatsResp,
  type ModelKind,
  type ApiLogItem,
  MODEL_CN,
} from "@/lib/api"

export type DailyPoint = {
  date: string
  count: number
  cost: number
  text_count?: number
  image_count?: number
  video_count?: number
  text_cost?: number
  image_cost?: number
  video_cost?: number
}
export type ModelDist = { model: string; cn: string; count: number; cost: number; pct: number; kind: ModelKind | "unknown" }
export type KindFilter = "all" | ModelKind
export type RangeDays = 1 | 7 | 14 | 30
export type CustomRange = { start: string; end: string }
export type FlowCol = "time" | "model" | "status" | "cost" | "duration" | "key"

const ALL_FLOW_COLS: FlowCol[] = ["time", "model", "status", "cost", "duration", "key"]
const FLOW_COLS_KEY = "douya_export_flow_cols"

// 历史调用日志里的旧调用名 → 现目录 ID（仅统计归类用，不影响真实数据）
const LOG_ALIAS: Record<string, string> = {
  "claude-opus-5-5": "cl-opus-5-5",
  "gpt-6-sol": "gt-6-sol",
}

const DAY_MS = 86400000
function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
function shiftDays(dateStr: string, delta: number): string {
  const d = new Date(dateStr + "T00:00:00")
  d.setDate(d.getDate() + delta)
  return ymd(d)
}
function mdShort(dateStr: string): string {
  return `${Number(dateStr.slice(5, 7))}月${Number(dateStr.slice(8, 10))}日`
}

export function useOverview() {
  const [stats, setStats] = useState<StatsResp | null>(null)
  const [loading, setLoading] = useState(true)
  const [errMsg, setErrMsg] = useState("")
  const [activeMetric, setActiveMetric] = useState<"count" | "cost">("count")
  const [kindMap, setKindMap] = useState<Record<string, ModelKind>>({})
  const [kindFilter, setKindFilter] = useState<KindFilter>("all")
  const [lastRefresh, setLastRefresh] = useState(0)
  const [rangeDays, setRangeDays] = useState<RangeDays>(30)
  const [customRange, setCustomRange] = useState<CustomRange | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrMsg("")
    try {
      const s = await fetchStats(customRange ? { start: customRange.start, end: customRange.end } : { days: rangeDays })
      setStats(s)
      setLastRefresh(Date.now())
    } catch (e) {
      setErrMsg((e as Error).message || "加载失败")
    } finally {
      setLoading(false)
    }
  }, [rangeDays, customRange])

  useEffect(() => { load() }, [load])

  // 看板自动刷新：页面可见时每 60 秒静默拉一次（不闪加载骨架，失败保留旧数据）
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return
      fetchStats(customRange ? { start: customRange.start, end: customRange.end } : { days: rangeDays })
        .then((s) => { setStats(s); setLastRefresh(Date.now()) })
        .catch(() => { /* 静默失败：保留上一次数据 */ })
    }, 60_000)
    return () => clearInterval(timer)
  }, [rangeDays, customRange])

  // 拉公开模型目录做「语言/图片/视频」归类；失败不影响看板主体（全部归为未知）
  useEffect(() => {
    let alive = true
    fetchPublicModels()
      .then((ms) => {
        if (!alive) return
        const m: Record<string, ModelKind> = {}
        for (const x of ms) m[x.id] = x.kind
        setKindMap(m)
      })
      .catch(() => { /* 归类失败时保持 unknown，不弹错 */ })
    return () => { alive = false }
  }, [])

  // 当前范围窗口（含首尾日期，YYYY-MM-DD）。后端日序列固定回传最近 30 天，前端按窗口截取。
  const todayStr = ymd(new Date())
  const winStart = customRange ? customRange.start : shiftDays(todayStr, -(rangeDays - 1))
  const winEnd = customRange ? customRange.end : todayStr
  const rangeLen = Math.max(1, Math.round((Date.parse(winEnd + "T00:00:00") - Date.parse(winStart + "T00:00:00")) / DAY_MS) + 1)
  const rangeTitle = customRange ? `${mdShort(customRange.start)} ~ ${mdShort(customRange.end)}` : `最近 ${rangeDays} 天`

  // 趋势图跟随类型筛选：按语言/图片/视频取后端细分值（旧数据无细分字段时该日为 0）
  const rawDaily: DailyPoint[] = stats?.daily_series || []
  const kindDaily: DailyPoint[] =
    kindFilter === "all"
      ? rawDaily
      : rawDaily.map((d) => ({
          date: d.date,
          count: d[`${kindFilter}_count`] ?? 0,
          cost: d[`${kindFilter}_cost`] ?? 0,
        }))
  const daily = kindDaily.filter((d) => d.date >= winStart && d.date <= winEnd)
  const maxDaily = Math.max(1, ...daily.map((d) => d.count))
  const maxCost = Math.max(0.01, ...daily.map((d) => d.cost))

  // 范围统计卡：范围内调用/消费按日序列求和；环比对比再前 N 天（数据不足时不显示）
  const rangeSeries = rawDaily.filter((d) => d.date >= winStart && d.date <= winEnd)
  const prevStart = shiftDays(winStart, -rangeLen)
  const prevEnd = shiftDays(winStart, -1)
  const prevSeries = rawDaily.filter((d) => d.date >= prevStart && d.date <= prevEnd)
  const rangeCalls = rangeSeries.reduce((a, d) => a + d.count, 0)
  const rangeCost = Math.round(rangeSeries.reduce((a, d) => a + d.cost, 0) * 100) / 100
  const prevCost = prevSeries.reduce((a, d) => a + d.cost, 0)
  const rangeDeltaPct: number | null =
    prevSeries.length === rangeLen && prevCost > 0
      ? Math.round(((rangeCost - prevCost) / prevCost) * 1000) / 10
      : null

  const totalModelCalls = Math.max(1, (stats?.model_distribution || []).reduce((a, b) => a + b.count, 0))
  const modelDist: ModelDist[] = (stats?.model_distribution || []).map((m) => {
    const id = LOG_ALIAS[m.model] || m.model
    return {
      ...m,
      cn: MODEL_CN[m.model] || m.model,
      pct: Math.round((m.count / totalModelCalls) * 100),
      kind: kindMap[id] || "unknown",
    }
  })

  // 类型筛选：全部 / 语言 / 图片 / 视频；历史目录中已下架的模型只计入「全部」
  const visibleDist = kindFilter === "all" ? modelDist : modelDist.filter((m) => m.kind === kindFilter)
  const kindTotals: Record<KindFilter, { count: number; cost: number }> = {
    all: { count: 0, cost: 0 },
    text: { count: 0, cost: 0 },
    image: { count: 0, cost: 0 },
    video: { count: 0, cost: 0 },
  }
  for (const m of modelDist) {
    kindTotals.all.count += m.count
    kindTotals.all.cost += m.cost
    if (m.kind !== "unknown") {
      kindTotals[m.kind].count += m.count
      kindTotals[m.kind].cost += m.cost
    }
  }

  // 供明细列表打「语言/图片/视频」标签；目录未收录（如已下架模型）返回 unknown 不打标
  const kindOf = (model: string): ModelKind | "unknown" =>
    kindMap[LOG_ALIAS[model] || model] || "unknown"

  // 流水导出字段（勾选结果本地记住；至少保留一列）
  const [exportCols, setExportCols] = useState<FlowCol[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(FLOW_COLS_KEY) || "null")
      if (Array.isArray(v) && v.length > 0) return v as FlowCol[]
    } catch { /* 忽略损坏的本地配置 */ }
    return ALL_FLOW_COLS
  })
  const toggleExportCol = (c: FlowCol) => {
    setExportCols((prev) => {
      const next = prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
      if (next.length === 0) return prev
      try { localStorage.setItem(FLOW_COLS_KEY, JSON.stringify(next)) } catch { /* 存不了不影响使用 */ }
      return next
    })
  }

  // 按当前范围 + 类型筛选导出 CSV（每日明细 + 模型明细 + 调用流水三段），前端生成下载
  const [exporting, setExporting] = useState(false)
  const exportCsv = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const esc = (v: string | number) => {
        const s = String(v)
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const kindLabel: Record<KindFilter, string> = { all: "全部", text: "语言", image: "图片", video: "视频" }
      const lines: string[] = []
      lines.push(`豆芽AI 数据看板导出,${rangeTitle},类型 ${kindLabel[kindFilter]}`)
      lines.push(`生成时间,${ymd(new Date())} ${new Date().toTimeString().slice(0, 8)}`)
      lines.push("")
      lines.push("每日明细")
      lines.push("日期,调用次数,消费(元)")
      for (const d of daily) lines.push([d.date, d.count, d.cost.toFixed(2)].map(esc).join(","))
      lines.push(`合计,${daily.reduce((a, d) => a + d.count, 0)},${daily.reduce((a, d) => a + d.cost, 0).toFixed(2)}`)
      lines.push("")
      lines.push("模型明细")
      lines.push("模型,调用次数,消费(元),占比(%)")
      for (const m of modelDist) lines.push([m.cn, m.count, m.cost.toFixed(2), m.pct].map(esc).join(","))

      // 第三段：范围内逐笔流水（复用流水接口分页拉取，最多 2000 条）
      let logs: ApiLogItem[] = []
      let capped = false
      try {
        const perPage = 200
        const maxRows = 2000
        let page = 1
        for (;;) {
          const res = await listLogs({ page, perPage, from: winStart })
          logs = logs.concat(res.items)
          if (logs.length >= res.total) break
          if (logs.length >= maxRows) { capped = true; break }
          page++
        }
        // 后端 from 为粗筛，前端按范围首尾日精确对齐（与日序列同口径）
        logs = logs.filter((l) => {
          const d = String(l.created).slice(0, 10)
          return d >= winStart && d <= winEnd
        })
        if (kindFilter !== "all") logs = logs.filter((l) => kindOf(l.model) === kindFilter)
      } catch {
        toast("流水获取失败，本次仅导出汇总部分")
      }
      const stMap: Record<string, string> = {
        success: "成功",
        failed: "失败",
        insufficient_balance: "余额不足",
        quota_exceeded: "超限额",
      }
      const colDefs = ([
        { k: "time", h: "时间", v: (l: ApiLogItem) => String(l.created).slice(0, 19) },
        { k: "model", h: "模型", v: (l: ApiLogItem) => MODEL_CN[l.model] || l.model },
        { k: "status", h: "状态", v: (l: ApiLogItem) => stMap[l.job_status] || l.job_status },
        { k: "cost", h: "消费(元)", v: (l: ApiLogItem) => l.cost.toFixed(2) },
        { k: "duration", h: "耗时(ms)", v: (l: ApiLogItem) => l.duration_ms ?? "" },
        { k: "key", h: "密钥", v: (l: ApiLogItem) => l.key_prefix },
      ] as { k: FlowCol; h: string; v: (l: ApiLogItem) => string | number }[]).filter((c) => exportCols.includes(c.k))
      lines.push("")
      lines.push(`调用流水${capped ? "（超出 2000 条已截断，可缩短范围分批导出）" : ""}`)
      lines.push(colDefs.map((c) => esc(c.h)).join(","))
      for (const l of logs) {
        lines.push(colDefs.map((c) => esc(c.v(l))).join(","))
      }

      const blob = new Blob(["" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `豆芽看板-${customRange ? `${customRange.start}至${customRange.end}` : `最近${rangeDays}天`}-${kindLabel[kindFilter]}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  // 页头操作
  const pickPreset = (n: RangeDays) => {
    setRangeDays(n)
    setCustomRange(null)
  }
  const openCustom = () => {
    if (customRange) return
    setCustomRange({ start: shiftDays(todayStr, -6), end: todayStr })
  }
  const setCustomBounds = (start: string, end: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return
    if (start > end) return
    setCustomRange({ start, end })
  }

  return {
    stats, loading, errMsg, load,
    daily, maxDaily, maxCost,
    activeMetric, setActiveMetric,
    modelDist: visibleDist,
    kindFilter, setKindFilter, kindTotals,
    kindOf, lastRefresh,
    rangeDays, customRange, pickPreset, openCustom, setCustomBounds,
    rangeTitle, winStart, winEnd,
    rangeCalls, rangeCost, rangeDeltaPct,
    exportCsv, exporting,
    exportCols, toggleExportCol,
  }
}
