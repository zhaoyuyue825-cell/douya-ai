import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { RefreshCw, Search, Wallet, Eraser, Pencil, Trash2, KeyRound, Copy } from "lucide-react"
import { toast } from "sonner"
import type { AdminUser } from "@/pages/Admin/useAdmin"
import { getPocketBaseUrl } from "@/lib/pb"

function fmtMoney(n: number) {
  return `¥${Number(n || 0).toFixed(2)}`
}

function displayName(u: AdminUser): string {
  if (u.username && u.username.trim()) return u.username
  if (u.useremail && u.useremail.trim()) return u.useremail
  // 兜底：没有任何身份信息时才显示内部 ID
  return u.user || "-"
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
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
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

export function UsersTab(props: {
  users: AdminUser[]
  total: number
  loading: boolean
  page: number
  pageSize: number
  query: string
  onQueryChange: (v: string) => void
  onPageChange: (p: number) => void
  onReload: () => void
  onAdjust: (user: string, delta: number, reason: string) => Promise<void>
  onClear: (user: string) => Promise<void>
  onDelete: (user: string) => Promise<void>
  onUpdate: (id: string, patch: { username?: string; email?: string; password?: string }) => Promise<void>
}) {
  const {
    users,
    total,
    loading,
    page,
    pageSize,
    query,
    onQueryChange,
    onPageChange,
    onReload,
    onAdjust,
    onClear,
    onDelete,
    onUpdate,
  } = props

  const [adjustTarget, setAdjustTarget] = useState<AdminUser | null>(null)
  const [adjustKind, setAdjustKind] = useState<"add" | "sub">("add")
  const [adjustAmount, setAdjustAmount] = useState("")
  const [adjustReason, setAdjustReason] = useState("")
  const [adjusting, setAdjusting] = useState(false)

  const [clearTarget, setClearTarget] = useState<AdminUser | null>(null)
  const [clearing, setClearing] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null)
  const [resetResult, setResetResult] = useState<{ username: string; new_password: string } | null>(null)
  const [resetting, setResetting] = useState(false)
  const [editTarget, setEditTarget] = useState<AdminUser | null>(null)
  const [editUsername, setEditUsername] = useState("")
  const [editEmail, setEditEmail] = useState("")
  const [editPassword, setEditPassword] = useState("")
  const [editing, setEditing] = useState(false)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">用户管理</h2>
        <p className="text-sm text-muted-foreground mt-1">查看并调整用户余额</p>
      </div>

      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="text-base">用户列表</CardTitle>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                className="pl-8 w-full sm:w-64"
                placeholder="按用户 ID 搜索"
                value={query}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onQueryChange(e.target.value)}
              />
            </div>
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
                  <TableHead>用户名 / 邮箱</TableHead>
                  <TableHead className="text-right">当前余额</TableHead>
                  <TableHead className="text-right hidden sm:table-cell">累计充值</TableHead>
                  <TableHead className="text-right hidden sm:table-cell">累计消费</TableHead>
                  <TableHead className="hidden 2xl:table-cell">注册时间</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      加载中…
                    </TableCell>
                  </TableRow>
                ) : users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      没有用户
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-sm">{displayName(u)}</span>
                          {u.useremail && u.username && u.useremail !== u.username && (
                            <div className="text-xs text-muted-foreground">{u.useremail}</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-primary whitespace-nowrap">
                        {fmtMoney(u.balance)}
                      </TableCell>
                      <TableCell className="text-right hidden sm:table-cell">{fmtMoney(u.total_charge)}</TableCell>
                      <TableCell className="text-right text-destructive hidden sm:table-cell">
                        {fmtMoney(u.total_consume)}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm hidden 2xl:table-cell whitespace-nowrap">
                        {new Date(u.created).toLocaleString("zh-CN")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => { setEditTarget(u); setEditUsername(u.username || ""); setEditEmail(u.useremail || ""); setEditPassword("") }}>
                            <Pencil className="w-3.5 h-3.5 mr-1" />编辑
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => { setResetTarget(u); setResetResult(null) }}>
                            <KeyRound className="w-3.5 h-3.5 mr-1" />重置密码
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAdjustTarget(u)
                              setAdjustKind("add")
                              setAdjustAmount("")
                              setAdjustReason("")
                            }}
                          >
                            <Wallet className="w-3.5 h-3.5 mr-1" />
                            加/扣款
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:bg-destructive/10 hover:border-destructive/40"
                            onClick={() => setClearTarget(u)}
                          >
                            <Eraser className="w-3.5 h-3.5 mr-1" />
                            清零
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setDeleteTarget(u)}
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-1" />
                            删除账号
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-border px-2">
            <Pager page={page} pageSize={pageSize} total={total} onPage={onPageChange} />
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>编辑账号资料</DialogTitle><DialogDescription>用户名、邮箱和新密码会同步用于电脑前台与手机端。密码留空表示不修改。</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5"><Label>用户名</Label><Input value={editUsername} onChange={(e) => setEditUsername(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>邮箱</Label><Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>新密码</Label><Input type="password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="留空则保持原密码" /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setEditTarget(null)}>取消</Button><Button disabled={editing || !editUsername.trim() || !editEmail.trim()} onClick={async () => { if (!editTarget) return; setEditing(true); try { await onUpdate(editTarget.user, { username: editUsername, email: editEmail, ...(editPassword ? { password: editPassword } : {}) }); setEditTarget(null) } finally { setEditing(false) } }}>{editing ? "保存中…" : "保存"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!adjustTarget} onOpenChange={(o) => !o && setAdjustTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>调整余额</DialogTitle>
            <DialogDescription>
              用户：<span className="font-mono text-xs">{adjustTarget?.user}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <RadioGroup
              value={adjustKind}
              onValueChange={(v) => setAdjustKind(v as "add" | "sub")}
              className="flex gap-4"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="add" id="kind-add" />
                <Label htmlFor="kind-add" className="text-primary font-medium">加款</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="sub" id="kind-sub" />
                <Label htmlFor="kind-sub" className="text-destructive font-medium">扣款</Label>
              </div>
            </RadioGroup>
            <div className="space-y-1.5">
              <Label htmlFor="adj-amount">金额</Label>
              <Input
                id="adj-amount"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-reason">理由</Label>
              <Input
                id="adj-reason"
                placeholder="例如：人工补款 / 异常扣款"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustTarget(null)}>
              取消
            </Button>
            <Button
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
              disabled={adjusting || !adjustAmount || Number(adjustAmount) <= 0}
              onClick={async () => {
                if (!adjustTarget) return
                setAdjusting(true)
                try {
                  const amt = Number(adjustAmount)
                  const delta = adjustKind === "add" ? amt : -amt
                  await onAdjust(adjustTarget.user, delta, adjustReason || (adjustKind === "add" ? "人工加款" : "人工扣款"))
                  setAdjustTarget(null)
                } finally {
                  setAdjusting(false)
                }
              }}
            >
              {adjusting ? "提交中…" : "确认"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!clearTarget} onOpenChange={(o) => !o && setClearTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认清零余额？</DialogTitle>
            <DialogDescription>
              将清零用户
              <span className="font-mono text-xs mx-1">{clearTarget?.user}</span>
              的余额，该操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearTarget(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={clearing}
              onClick={async () => {
                if (!clearTarget) return
                setClearing(true)
                try {
                  await onClear(clearTarget.user)
                  setClearTarget(null)
                } finally {
                  setClearing(false)
                }
              }}
            >
              {clearing ? "处理中…" : "确认清零"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认删除账号？</DialogTitle>
            <DialogDescription>
              将永久删除账号「{deleteTarget ? displayName(deleteTarget) : ""}」及其余额、令牌、流水和充值记录。该账号在手机和电脑上都会失效，此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>取消</Button>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={async () => {
                if (!deleteTarget) return
                setDeleting(true)
                try {
                  await onDelete(deleteTarget.user)
                  setDeleteTarget(null)
                } finally {
                  setDeleting(false)
                }
              }}
            >
              {deleting ? "删除中…" : "永久删除账号"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>重置账号密码</DialogTitle>
            <DialogDescription>
              将为账号「{resetTarget ? displayName(resetTarget) : ""}」生成一个新的临时密码。请把新密码复制后通过安全方式转告用户，用户下次登录时使用。
            </DialogDescription>
          </DialogHeader>
          {resetResult ? (
            <div className="space-y-3 py-2">
              <div className="rounded-md border bg-muted/30 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">用户名</span>
                  <span className="font-medium">{resetResult.username}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">新密码</span>
                  <div className="flex items-center gap-2">
                    <code className="rounded bg-primary/10 px-2 py-1 text-sm font-mono font-semibold text-primary">{resetResult.new_password}</code>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => {
                        navigator.clipboard.writeText(resetResult.new_password).then(() => toast.success("密码已复制")).catch(() => toast.error("复制失败，请手动选择"))
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">提示：建议用户首次登录后立即在个人设置中修改密码。</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-2">点击下方按钮，系统将自动生成 8 位临时密码并立即生效。</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetTarget(null)}>关闭</Button>
            {!resetResult && (
              <Button
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
                disabled={resetting}
                onClick={async () => {
                  if (!resetTarget) return
                  setResetting(true)
                  try {
                    const res = await fetch(`${getPocketBaseUrl()}/api/admin/users/reset-password`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json", "x-admin-password": localStorage.getItem("admin_pwd") || "" },
                      body: JSON.stringify({ user: resetTarget.user }),
                    })
                    const data = await res.json().catch(() => ({}))
                    if (!res.ok || !data?.ok) throw new Error(data?.message || data?.error || "重置失败")
                    setResetResult({ username: data.username || displayName(resetTarget), new_password: data.new_password })
                    toast.success("密码已重置")
                    onReload()
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "重置失败")
                  } finally {
                    setResetting(false)
                  }
                }}
              >
                {resetting ? "生成中…" : "生成临时密码"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
