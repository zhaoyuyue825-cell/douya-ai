import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RefreshCw } from "lucide-react"
import type { AdminLog } from "@/pages/Admin/useAdmin"

export function ApiLogsTab(props: {
  items: AdminLog[]
  total: number
  loading: boolean
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  onReload: () => void
}) {
  const { items, total, loading, page, pageSize, onPageChange, onReload } = props
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">调用日志</h2>
        <p className="text-sm text-muted-foreground mt-1">电脑端与手机端查看同一份全平台调用记录</p>
      </div>
      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">日志列表</CardTitle>
          <Button variant="outline" size="icon" onClick={onReload} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto table-responsive">
            <Table>
              <TableHeader><TableRow><TableHead>时间</TableHead><TableHead>用户</TableHead><TableHead>模型</TableHead><TableHead>状态</TableHead><TableHead className="text-right">费用</TableHead><TableHead className="hidden sm:table-cell">耗时</TableHead><TableHead className="hidden md:table-cell">提示词 / 错误</TableHead></TableRow></TableHeader>
              <TableBody>
                {items.length === 0 ? <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">{loading ? "加载中…" : "暂无调用日志"}</TableCell></TableRow> : items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{new Date(item.created).toLocaleString("zh-CN")}</TableCell>
                    <TableCell><div className="text-sm font-medium">{item.username || item.user}</div><div className="text-xs text-muted-foreground">{item.useremail || item.key_prefix || "-"}</div></TableCell>
                    <TableCell className="font-mono text-xs max-w-48 truncate">{item.model || "-"}</TableCell>
                    <TableCell><Badge variant={item.job_status === "success" ? "default" : "destructive"}>{item.job_status || "-"}</Badge></TableCell>
                    <TableCell className="text-right">¥{Number(item.cost || 0).toFixed(2)}</TableCell>
                    <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">{item.duration_ms ? `${item.duration_ms}ms` : "-"}</TableCell>
                    <TableCell className="hidden md:table-cell max-w-80 truncate text-xs text-muted-foreground" title={item.error_message || item.prompt_preview}>{item.error_message || item.prompt_preview || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-border px-4 py-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">共 {total} 条 · 第 {page} / {totalPages} 页</span>
            <div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>上一页</Button><Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>下一页</Button></div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
