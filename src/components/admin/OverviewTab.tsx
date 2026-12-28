import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { AlertTriangle } from "lucide-react"
import {
  Users,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  KeyRound,
  Activity,
} from "lucide-react"
import { toast } from "sonner"
import type { AdminStats, SweepRecord } from "@/pages/Admin/useAdmin"

function fmtMoney(n: number) {
  return `¥${Number(n || 0).toFixed(2)}`
}

const cards: {
  key: keyof AdminStats
  label: string
  icon: React.ComponentType<{ className?: string }>
  money?: boolean
  accent?: string
}[] = [
  { key: "totalUsers", label: "总用户数", icon: Users },
  { key: "totalBalance", label: "平台总余额", icon: Wallet, money: true, accent: "text-primary" },
  { key: "totalCharge", label: "累计充值", icon: ArrowDownToLine, money: true },
  { key: "totalConsume", label: "累计消费", icon: ArrowUpFromLine, money: true },
  { key: "pendingCharge", label: "待审核充值", icon: Clock, money: true },
  { key: "todayCalls", label: "今日调用次数", icon: Activity },
  { key: "totalKeys", label: "API 密钥总数", icon: KeyRound },
]

export function OverviewTab(props: {
  stats: AdminStats | null
  loading: boolean
  onSweepStuck?: () => Promise<{ swept: number; refund_total: number }>
  onRefresh?: () => void
  sweepRecords?: SweepRecord[]
  sweepTotal?: number
  sweepRefundTotal?: number
}) {
  const { stats, loading, onSweepStuck, onRefresh, sweepRecords, sweepTotal, sweepRefundTotal } = props
  const [sweeping, setSweeping] = useState(false)
  const stuck = stats?.stuckJobs
  const doSweep = async () => {
    if (!onSweepStuck || !stuck) return
    if (!window.confirm(`确认清理 ${stuck.count} 个滞留任务？将退回各自预扣款并标记失败。`)) return
    setSweeping(true)
    try {
      const r = await onSweepStuck()
      toast.success(`已清理 ${r.swept} 个滞留任务，退回 ¥${Number(r.refund_total || 0).toFixed(2)}`)
      onRefresh?.()
    } catch (e: any) {
      toast.error(e?.message || "清理失败，请稍后重试")
    } finally {
      setSweeping(false)
    }
  }
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">数据概览</h2>
        <p className="text-sm text-muted-foreground mt-1">平台整体运行数据一览</p>
      </div>

      {stuck && stuck.count > 0 && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-destructive shrink-0 hidden sm:block" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-foreground">
                {stuck.count} 个任务超时未出结果，约占用预扣款 {fmtMoney(stuck.reserved)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                重试窗口已耗尽（上游长时间无响应），不会自动结算。建议检查对应渠道密钥后一键清理退款。
                {stuck.sample.length > 0 && (
                  <span className="font-mono"> 示例：{stuck.sample.slice(0, 3).map((s) => s.model).join("、")}</span>
                )}
              </div>
            </div>
            {onSweepStuck && (
              <Button
                size="sm"
                variant="outline"
                className="text-destructive border-destructive/40 hover:bg-destructive/10 shrink-0"
                disabled={sweeping}
                onClick={doSweep}
              >
                {sweeping ? "清理中…" : "一键清理退款"}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {sweepRecords && sweepRecords.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
              <span>滞留清理记录</span>
              <span className="text-xs font-normal text-muted-foreground">
                累计清理 {sweepTotal ?? sweepRecords.length} 个任务 · 共退款 {fmtMoney(sweepRefundTotal ?? 0)}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-2 pb-3">
            <div className="overflow-x-auto rounded-md border border-border/60">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border/60 bg-muted/30">
                    <th className="px-3 py-2 font-medium whitespace-nowrap">时间</th>
                    <th className="px-3 py-2 font-medium whitespace-nowrap">用户</th>
                    <th className="px-3 py-2 font-medium whitespace-nowrap">模型</th>
                    <th className="px-3 py-2 font-medium whitespace-nowrap">任务号</th>
                    <th className="px-3 py-2 font-medium whitespace-nowrap text-right">退款</th>
                  </tr>
                </thead>
                <tbody>
                  {sweepRecords.slice(0, 8).map((r) => (
                    <tr key={r.id} className="border-b border-border/40 last:border-b-0">
                      <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                        {new Date(r.created).toLocaleString("zh-CN")}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.username || r.user}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.model_slug || "-"}</td>
                      <td className="px-3 py-2 font-mono text-muted-foreground max-w-[160px] truncate">
                        {r.job_id || "-"}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-right font-medium text-primary">
                        +{fmtMoney(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sweepRecords.length > 8 && (
              <div className="px-3 pt-2 text-xs text-muted-foreground">
                仅显示最近 8 条，完整记录可在流水页按退款查看。
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c) => {
          const Icon = c.icon
          const val = stats?.[c.key]
          return (
            <Card
              key={c.key}
              className="shadow-sm hover:shadow-md transition-shadow border-border/60"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {c.label}
                </CardTitle>
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center bg-primary/10 ${
                    c.accent || "text-primary"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </CardHeader>
              <CardContent>
                {loading || !stats ? (
                  <Skeleton className="h-8 w-24" />
                ) : (
                  <div className={`text-2xl font-bold ${c.accent || ""}`}>
                    {c.money ? fmtMoney(val as number) : (val as number).toLocaleString("zh-CN")}
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
