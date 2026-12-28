import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RefreshCw, Trash2 } from "lucide-react"
import type { AdminLoginLog } from "@/pages/Admin/useAdmin"

const ROLE_LABEL: Record<string, string> = { member: "会员", admin: "管理后台", app: "桌面端" }

function resultText(item: AdminLoginLog): string {
  if (item.ok) return "通过"
  if (item.status === 429) return "触发锁定"
  if (item.status === 401) return "账号或密码错误"
  if (item.status === 400) return "验证码拦截"
  if (!item.status) return "失败"
  return `失败 (${item.status})`
}

export function LoginLogsTab(props: {
  items: AdminLoginLog[]
  total: number
  loading: boolean
  page: number
  pageSize: number
  onlyFailed: boolean
  role: string
  onOnlyFailedChange: (v: boolean) => void
  onRoleChange: (v: string) => void
  onPageChange: (page: number) => void
  onReload: () => void
  onClear: () => void
}) {
  const { items, total, loading, page, pageSize, onlyFailed, role, onOnlyFailedChange, onRoleChange, onPageChange, onReload, onClear } = props
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">登录日志</h2>
        <p className="text-sm text-muted-foreground mt-1">谁在尝试登录、有没有机器撞库，这里一目了然（保留最近 90 天）</p>
      </div>
      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base">登录记录</CardTitle>
          <div className="flex items-center gap-2">
            <Button variant={onlyFailed ? "default" : "outline"} size="sm" onClick={() => onOnlyFailedChange(!onlyFailed)}>只看失败</Button>
            <Button variant={!role ? "default" : "outline"} size="sm" onClick={() => onRoleChange("")}>全部端</Button>
            <Button variant={role === "member" ? "default" : "outline"} size="sm" onClick={() => onRoleChange("member")}>会员</Button>
            <Button variant={role === "admin" ? "default" : "outline"} size="sm" onClick={() => onRoleChange("admin")}>后台</Button>
            <Button variant={role === "app" ? "default" : "outline"} size="sm" onClick={() => onRoleChange("app")}>桌面端</Button>
            <Button variant="outline" size="sm" onClick={onClear} disabled={loading || total === 0}><Trash2 className="w-4 h-4 mr-1" />清空</Button>
            <Button variant="outline" size="icon" onClick={onReload} disabled={loading}><RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /></Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto table-responsive">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>入口</TableHead>
                  <TableHead>账号</TableHead>
                  <TableHead>结果</TableHead>
                  <TableHead>来源 IP</TableHead>
                  <TableHead className="hidden md:table-cell">设备标识</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      {loading ? "加载中…" : "暂无登录记录"}
                    </TableCell>
                  </TableRow>
                ) : items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{new Date(item.created).toLocaleString("zh-CN")}</TableCell>
                    <TableCell className="text-xs">{item.kind === "register" ? "注册" : "登录"} · {ROLE_LABEL[item.role] || item.role}</TableCell>
                    <TableCell className="text-sm max-w-40 truncate" title={item.account}>{item.account || "-"}</TableCell>
                    <TableCell><Badge variant={item.ok ? "default" : "destructive"}>{resultText(item)}</Badge></TableCell>
                    <TableCell className="font-mono text-xs">{item.ip || "-"}</TableCell>
                    <TableCell className="hidden md:table-cell max-w-72 truncate text-xs text-muted-foreground" title={item.ua}>{item.ua || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-border px-4 py-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">共 {total} 条 · 第 {page} / {totalPages} 页</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>上一页</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>下一页</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
