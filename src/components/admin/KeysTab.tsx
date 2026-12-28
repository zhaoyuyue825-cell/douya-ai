import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Power, RefreshCw, Plus, Pencil, Trash2, Copy } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { useState } from "react"
import type { AdminKey } from "@/pages/Admin/useAdmin"

function keyDisplayName(k: AdminKey): string {
  if (k.username && k.username.trim()) return k.username
  if (k.useremail && k.useremail.trim()) return k.useremail
  return k.user || "-"
}

function fmtTime(s: string) {
  if (!s) return "-"
  try {
    return new Date(s).toLocaleString("zh-CN")
  } catch {
    return s
  }
}

function StatusBadge({ status }: { status: AdminKey["status"] }) {
  if (status === "enabled")
    return <Badge className="bg-primary/15 text-primary border-primary/20">启用</Badge>
  return <Badge variant="secondary" className="text-muted-foreground">禁用</Badge>
}

function Pager(props: {
  page: number
  pageSize: number
  total: number
  onPage: (p: number) => void
}) {
  const { page, pageSize, total, onPage } = props
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-3 text-sm">
      <span className="text-muted-foreground">共 {total} 条 · 第 {page} / {totalPages} 页</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          上一页
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          下一页
        </Button>
      </div>
    </div>
  )
}

export function KeysTab(props: {
  keys: AdminKey[]
  total: number
  loading: boolean
  page: number
  pageSize: number
  onPageChange: (p: number) => void
  onReload: () => void
  onToggle: (id: string, currentStatus: AdminKey["status"]) => Promise<void>
  onCreate: (payload: { user?: string; display_name: string; total_quota: number; group: string }) => Promise<string>
  onUpdate: (id: string, patch: { display_name?: string; total_quota?: number; group?: string; status?: AdminKey["status"] }) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const { keys, total, loading, page, pageSize, onPageChange, onReload, onToggle, onCreate, onUpdate, onDelete } = props
  const [editing, setEditing] = useState<AdminKey | null>(null)
  const [creating, setCreating] = useState(false)
  const [displayName, setDisplayName] = useState("")
  const [quota, setQuota] = useState("")
  const [group, setGroup] = useState("all")
  const [fullKey, setFullKey] = useState("")
  const [saving, setSaving] = useState(false)

  function openCreate() {
    setEditing(null); setDisplayName("分镜工具"); setQuota("1"); setGroup("all"); setCreating(true)
  }
  function openEdit(key: AdminKey) {
    setEditing(key); setDisplayName(key.display_name); setQuota(String(key.total_quota)); setGroup(key.group || "all"); setCreating(true)
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">API 密钥</h2>
        <p className="text-sm text-muted-foreground mt-1">查看并管理全平台 API 密钥状态</p>
      </div>

      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="text-base">密钥列表</CardTitle>
          <div className="flex gap-2">
            <Button onClick={openCreate} className="bg-primary text-primary-foreground"><Plus className="w-4 h-4 mr-1" />创建令牌</Button>
            <Button variant="outline" size="icon" onClick={onReload} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto table-responsive">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>创建时间</TableHead>
                  <TableHead>所属用户</TableHead>
                  <TableHead>名称</TableHead>
                  <TableHead className="hidden sm:table-cell">密钥前缀</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="text-right hidden sm:table-cell">总额度</TableHead>
                  <TableHead className="text-right hidden sm:table-cell">已用</TableHead>
                  <TableHead className="hidden 2xl:table-cell">分组</TableHead>
                  <TableHead className="hidden 2xl:table-cell">最后使用</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && keys.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">
                      加载中…
                    </TableCell>
                  </TableRow>
                ) : keys.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">
                      没有密钥
                    </TableCell>
                  </TableRow>
                ) : (
                  keys.map((k) => {
                    const used = Number(k.used_quota || 0)
                    const total2 = Number(k.total_quota || 0)
                    return (
                      <TableRow key={k.id}>
                        <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                          {fmtTime(k.created)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <span className="font-medium text-sm">{keyDisplayName(k)}</span>
                            {k.useremail && k.username && k.useremail !== k.username && (
                              <span className="text-xs text-muted-foreground">{k.useremail}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">{k.display_name || "-"}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground hidden sm:table-cell">
                          {k.key_prefix || "-"}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={k.status} />
                        </TableCell>
                        <TableCell className="text-right hidden sm:table-cell">{total2.toLocaleString("zh-CN")}</TableCell>
                        <TableCell className="text-right hidden sm:table-cell">
                          <span className={used > 0 ? "text-primary font-medium" : ""}>
                            {used.toLocaleString("zh-CN")}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground hidden 2xl:table-cell">
                          {k.group || "-"}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm whitespace-nowrap hidden 2xl:table-cell">
                          {fmtTime(k.last_used_at)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="outline" onClick={() => openEdit(k)}><Pencil className="w-3.5 h-3.5" /></Button>
                            <Button
                              size="sm"
                              variant={k.status === "enabled" ? "outline" : "default"}
                              className={k.status === "enabled" ? "text-destructive hover:bg-destructive/10 hover:border-destructive/40" : "bg-primary hover:bg-primary/90 text-primary-foreground"}
                              onClick={() => onToggle(k.id, k.status)}
                            ><Power className="w-3.5 h-3.5" /></Button>
                            <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive/10" onClick={async () => { if (window.confirm("确认删除这把令牌？")) await onDelete(k.id) }}><Trash2 className="w-3.5 h-3.5" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-border px-2">
            <Pager page={page} pageSize={pageSize} total={total} onPage={onPageChange} />
          </div>
        </CardContent>
      </Card>

      <Dialog open={creating} onOpenChange={(open) => { setCreating(open); if (!open) setEditing(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "编辑令牌" : "创建令牌"}</DialogTitle><DialogDescription>电脑与手机后台操作后，前台令牌列表会读取同一份数据。</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5"><Label>名称</Label><Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>额度</Label><Input type="number" min="0.01" step="0.01" value={quota} onChange={(e) => setQuota(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>分组</Label><Input value={group} onChange={(e) => setGroup(e.target.value)} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCreating(false)}>取消</Button><Button disabled={saving || !displayName.trim() || !(Number(quota) > 0)} onClick={async () => { setSaving(true); try { if (editing) await onUpdate(editing.id, { display_name: displayName, total_quota: Number(quota), group }); else { const key = await onCreate({ display_name: displayName, total_quota: Number(quota), group }); setFullKey(key) } setCreating(false) } finally { setSaving(false) } }}>{saving ? "保存中…" : "保存"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!fullKey} onOpenChange={(open) => !open && setFullKey("")}>
        <DialogContent><DialogHeader><DialogTitle>令牌创建成功</DialogTitle><DialogDescription>完整密钥只显示一次，请立即保存。</DialogDescription></DialogHeader><div className="rounded-lg border border-dashed border-primary/40 bg-primary/5 p-4 font-mono text-sm break-all">{fullKey}</div><DialogFooter><Button onClick={() => { navigator.clipboard.writeText(fullKey); toast.success("完整密钥已复制") }}><Copy className="w-4 h-4 mr-1" />复制密钥</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  )
}
