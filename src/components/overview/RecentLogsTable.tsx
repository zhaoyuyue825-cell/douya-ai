import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { ExternalLink } from "lucide-react"
import { MODEL_CN, assetUrl, type ApiLogItem, type ModelKind } from "@/lib/api"

type Props = {
  logs: ApiLogItem[]
  kindOf: (model: string) => ModelKind | "unknown"
}

const KIND_LABEL: Partial<Record<ModelKind | "unknown", string>> = {
  text: "语言",
  image: "图片",
  video: "视频",
}

function fmtTime(s: string) {
  try {
    const d = new Date(s)
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
  } catch { return s }
}

function StatusBadge({ s }: { s: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    success: { label: "成功", cls: "text-primary bg-primary/10 border-primary/20" },
    failed: { label: "失败", cls: "text-destructive bg-destructive/10 border-destructive/20" },
    insufficient_balance: { label: "余额不足", cls: "text-destructive bg-destructive/10 border-destructive/20" },
    quota_exceeded: { label: "额度超限", cls: "text-muted-foreground bg-muted border-border" },
  }
  const info = map[s] || { label: s, cls: "text-muted-foreground bg-muted border-border" }
  return <Badge variant="outline" className={`font-normal ${info.cls}`}>{info.label}</Badge>
}

export function RecentLogsTable({ logs, kindOf }: Props) {
  return (
    <Card className="rounded-2xl bg-card shadow-sm border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">最近调用</h3>
          <p className="text-xs text-muted-foreground mt-0.5">最近 10 次请求</p>
        </div>
      </div>
      <div className="overflow-x-auto table-responsive rounded-lg"><Table>
          <TableHeader>
            <TableRow className="bg-muted/30">
              <TableHead className="text-xs">时间</TableHead>
              <TableHead className="text-xs">模型</TableHead>
              <TableHead className="text-xs">密钥前缀</TableHead>
              <TableHead className="text-xs text-right">扣费</TableHead>
              <TableHead className="text-xs">状态</TableHead>
              <TableHead className="text-xs w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.length === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-sm text-muted-foreground">暂无调用记录</TableCell></TableRow>
            )}
            {logs.map((log) => (
              <TableRow key={log.id} className="hover:bg-muted/20">
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{fmtTime(log.created)}</TableCell>
                <TableCell className="text-sm text-foreground max-w-[220px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{MODEL_CN[log.model] || log.model}</span>
                    {KIND_LABEL[kindOf(log.model)] && (
                      <span className="shrink-0 rounded border border-border bg-muted/40 px-1 py-px text-[10px] font-normal text-muted-foreground">
                        {KIND_LABEL[kindOf(log.model)]}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{log.key_prefix}...</TableCell>
                <TableCell className="text-sm text-right tabular-nums text-foreground">¥{log.cost.toFixed(4)}</TableCell>
                <TableCell><StatusBadge s={log.job_status} /></TableCell>
                <TableCell>
                  {log.result_url && (
                    <a href={assetUrl(log.result_url)} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-primary">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  )
}
