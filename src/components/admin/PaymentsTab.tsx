import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Check, X, RefreshCw, ChevronLeft, ChevronRight, MessageCircle, Smartphone } from "lucide-react"

function MethodBadge({ method }: { method: string }) {
  if (method === "alipay") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-secondary text-secondary-foreground border border-border px-2 py-0.5 text-[11px] font-medium">
      <Smartphone className="h-3 w-3" /> 支付宝
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 text-[11px] font-medium">
      <MessageCircle className="h-3 w-3" /> 微信
    </span>
  )
}
import { cn } from "@/lib/utils"
import type { AdminPayment } from "@/pages/Admin/useAdmin"
import { useIsDesktop } from "@/hooks/useIsDesktop"

function fmtMoney(n: number) { return `¥${Number(n || 0).toFixed(2)}` }

function StatusBadge({ status }: { status: AdminPayment["status"] }) {
  if (status === "pending") return <Badge variant="secondary" className="bg-accent text-accent-foreground border-border">待审核</Badge>
  if (status === "approved") return <Badge className="bg-primary/15 text-primary border-primary/30">已通过</Badge>
  return <Badge variant="destructive" className="bg-destructive/15 text-destructive border-destructive/30">已拒绝</Badge>
}

const STATUS_TABS: { key: AdminPayment["status"] | "all"; label: string }[] = [
  { key: "pending", label: "待审核" },
  { key: "approved", label: "已通过" },
  { key: "rejected", label: "已拒绝" },
  { key: "all", label: "全部" },
]

function Pager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex items-center justify-between px-1 py-3 text-sm">
      <span className="text-muted-foreground text-xs">{page}/{totalPages} 页 · 共 {total} 条</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="h-9 w-9 p-0" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <Button variant="outline" size="sm" className="h-9 w-9 p-0" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}

export function PaymentsTab(props: {
  payments: AdminPayment[]
  total: number
  loading: boolean
  status: "pending" | "approved" | "rejected" | "all"
  page: number
  pageSize: number
  onStatusChange: (s: "pending" | "approved" | "rejected" | "all") => void
  onPageChange: (p: number) => void
  onReload: () => void
  onReview: (id: string, action: "approve" | "reject") => Promise<void>
}) {
  const { payments, total, loading, status, page, pageSize, onStatusChange, onPageChange, onReload, onReview } = props
  const isDesktop = useIsDesktop()

  return (
    <div className="space-y-4">
      {isDesktop ? (
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">充值审核</h2>
            <p className="text-sm text-muted-foreground mt-1">审核用户提交的充值申请</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1 p-1 bg-muted rounded-lg">
              {STATUS_TABS.map((t) => (
                <button key={t.key} onClick={() => onStatusChange(t.key)}
                  className={cn("px-3 py-1.5 rounded-md text-sm font-medium transition",
                    status === t.key ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                  {t.label}
                </button>
              ))}
            </div>
            <Button variant="outline" size="icon" onClick={onReload} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg font-bold">充值审核</h2>
              <p className="text-xs text-muted-foreground">审核用户的充值申请</p>
            </div>
            <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onReload} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 p-1 bg-muted rounded-lg">
            {STATUS_TABS.map((t) => (
              <button key={t.key} onClick={() => onStatusChange(t.key)}
                className={cn("py-2 rounded-md text-xs font-medium transition",
                  status === t.key ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && payments.length === 0 && (
        <div className="text-center py-16 text-muted-foreground text-sm">加载中…</div>
      )}
      {!loading && payments.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <div className="text-4xl mb-2 opacity-30">📋</div>
          <div className="text-sm">暂无{status === "pending" ? "待审核" : ""}记录</div>
        </div>
      )}

      {payments.length > 0 && (
        isDesktop ? (
          <div className="rounded-xl border border-border/60 overflow-hidden bg-card">
            <div className="overflow-x-auto table-responsive">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>提交时间</TableHead>
                    <TableHead>用户</TableHead>
                    <TableHead className="text-right">金额</TableHead>
                    <TableHead>方式</TableHead>
                    <TableHead>交易号 / 联系方式</TableHead>
                    <TableHead>备注</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-muted-foreground text-sm whitespace-nowrap">{new Date(p.created).toLocaleString("zh-CN")}</TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">{p.username || p.user}</div>
                        {p.useremail && <div className="text-xs text-muted-foreground">{p.useremail}</div>}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-primary text-base">{fmtMoney(p.amount)}</TableCell>
                      <TableCell><MethodBadge method={p.method} /></TableCell>
                      <TableCell>
                        <div className="font-mono text-xs text-foreground/80 break-all">{p.transaction_no || "未填单号"}</div>
                        {p.contact && <div className="text-xs text-muted-foreground mt-0.5">{p.contact}</div>}
                      </TableCell>
                      <TableCell className="text-sm max-w-[160px] truncate" title={p.remark}>{p.remark || "-"}</TableCell>
                      <TableCell><StatusBadge status={p.status} /></TableCell>
                      <TableCell className="text-right">
                        {p.status === "pending" ? (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground h-9" onClick={() => onReview(p.id, "approve")}>
                              <Check className="w-4 h-4 mr-1" />通过
                            </Button>
                            <Button size="sm" variant="destructive" className="h-9" onClick={() => onReview(p.id, "reject")}>
                              <X className="w-4 h-4 mr-1" />拒绝
                            </Button>
                          </div>
                        ) : <span className="text-xs text-muted-foreground">已处理</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="border-t"><Pager page={page} total={total} pageSize={pageSize} onPage={onPageChange} /></div>
          </div>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => (
              <div key={p.id} className="bg-card rounded-xl border border-border/60 shadow-sm overflow-hidden">
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-base truncate">{p.username || p.user}</div>
                      <div className="mt-1"><MethodBadge method={p.method} /></div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-2xl font-bold text-primary leading-none">{fmtMoney(p.amount)}</div>
                      <div className="mt-1.5 flex justify-end"><StatusBadge status={p.status} /></div>
                    </div>
                  </div>

                  <div className="text-xs space-y-1.5 pt-2 border-t border-border/40 text-muted-foreground">
                    <div className="flex justify-between gap-2">
                      <span>提交时间</span>
                      <span className="font-medium text-foreground/80">{new Date(p.created).toLocaleString("zh-CN")}</span>
                    </div>
                    {p.transaction_no && (
                      <div className="flex justify-between gap-2">
                        <span className="shrink-0">交易号</span>
                        <span className="font-mono text-foreground/80 text-right break-all">{p.transaction_no}</span>
                      </div>
                    )}
                    {p.contact && (
                      <div className="flex justify-between gap-2">
                        <span className="shrink-0">联系方式</span>
                        <span className="text-foreground/80 text-right break-all">{p.contact}</span>
                      </div>
                    )}
                    {p.remark && (
                      <div className="flex justify-between gap-2">
                        <span className="shrink-0">备注</span>
                        <span className="text-foreground/80 text-right">{p.remark}</span>
                      </div>
                    )}
                  </div>
                </div>

                {p.status === "pending" && (
                  <div className="grid grid-cols-2 border-t border-border/60">
                    <button onClick={() => onReview(p.id, "approve")}
                      className="py-4 text-primary font-semibold text-base active:bg-primary/5 border-r border-border/60 flex items-center justify-center gap-1.5">
                      <Check className="w-5 h-5" strokeWidth={3} />通过
                    </button>
                    <button onClick={() => onReview(p.id, "reject")}
                      className="py-4 text-destructive font-semibold text-base active:bg-destructive/5 flex items-center justify-center gap-1.5">
                      <X className="w-5 h-5" strokeWidth={3} />拒绝
                    </button>
                  </div>
                )}
              </div>
            ))}
            <Pager page={page} total={total} pageSize={pageSize} onPage={onPageChange} />
          </div>
        )
      )}
    </div>
  )
}
