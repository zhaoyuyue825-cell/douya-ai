import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Upload, RefreshCw, KeyRound, Unlock, Inbox, Trash2, Ban, CircleCheck, UserCog, Plus, Search, Loader2, ShieldCheck, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { getPocketBaseUrl } from "@/lib/pb"

type KeyTestResult = { running?: boolean; verdict?: string; message?: string }

const VERDICT_META: Record<string, { label: string; cls: string }> = {
  key_valid: { label: "可用", cls: "text-primary" },
  key_not_found: { label: "上游查无此 Key", cls: "text-destructive" },
  key_rejected: { label: "上游拒绝", cls: "text-destructive" },
  unreachable: { label: "连不上上游", cls: "text-muted-foreground" },
  inconclusive: { label: "判定失败，请重试", cls: "text-muted-foreground" },
}

// 通道一键验证：后端用与任务转发相同的出口探测这把 Key 在上游是否被识别
async function rhTestKey(id: string): Promise<{ verdict: string; message: string }> {
  const res = await fetch(`${getPocketBaseUrl()}/api/admin/rh-keys/${id}/test`, {
    method: "POST",
    cache: "no-store",
    headers: {
      "x-admin-password": localStorage.getItem("admin_pwd") || "",
      "Content-Type": "application/json",
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data?.ok) throw new Error(data?.message || data?.error || `验证失败 (${res.status})`)
  return { verdict: String(data.verdict || "unreachable"), message: String(data.message || "") }
}

export type UserRhKey = {
  id: string
  key_prefix: string
  assigned_at?: string
  remark?: string
  inflight?: number
}

export type UserBindResult = {
  user: { id: string; username: string; email: string }
  count: number
  items: UserRhKey[]
}

export function MemberBindPanel({
  onLookup,
  onGrant,
  onRelease,
  onGrantExternal,
  onChanged,
  presetKeyword,
}: {
  onLookup: (keyword: string) => Promise<UserBindResult>
  onGrant: (user: string, note?: string) => Promise<unknown>
  onRelease: (id: string, force?: boolean) => Promise<unknown>
  onGrantExternal?: (user: string, keyValue: string, note?: string) => Promise<unknown>
  onChanged: () => void
  presetKeyword?: string
}) {
  const [kw, setKw] = useState("")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<UserBindResult | null>(null)
  const [grantOpen, setGrantOpen] = useState(false)
  const [grantNote, setGrantNote] = useState("")
  const [extOpen, setExtOpen] = useState(false)
  const [extKey, setExtKey] = useState("")
  const [extNote, setExtNote] = useState("")
  const [testMap, setTestMap] = useState<Record<string, KeyTestResult>>({})

  async function runTest(item: UserRhKey) {
    setTestMap((m) => ({ ...m, [item.id]: { running: true } }))
    try {
      const r = await rhTestKey(item.id)
      setTestMap((m) => ({ ...m, [item.id]: { verdict: r.verdict, message: r.message } }))
      if (r.verdict === "key_valid") toast.success(`通道 ${item.key_prefix}：${r.message}`)
      else toast.error(`通道 ${item.key_prefix}：${r.message}`)
    } catch (e) {
      setTestMap((m) => ({ ...m, [item.id]: { verdict: "unreachable", message: e instanceof Error ? e.message : "验证失败" } }))
      toast.error(e instanceof Error ? e.message : "验证失败")
    }
  }

  async function doGrantExternal() {
    if (!result) return
    const k = extKey.trim()
    if (k.length < 8) {
      toast.error("请粘贴完整的 Key（至少 8 位）")
      return
    }
    setBusy(true)
    try {
      await onGrantExternal?.(result.user.username || kw.trim(), k, extNote.trim() || undefined)
      setExtOpen(false)
      setExtKey("")
      setExtNote("")
      setResult(await onLookup(result.user.username))
      onChanged()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "录入绑定失败")
    } finally {
      setBusy(false)
    }
  }

  async function lookup(k: string) {
    const q = k.trim()
    if (!q) {
      toast.error("请输入用户名 / 邮箱 / 用户 ID")
      return
    }
    setBusy(true)
    try {
      setResult(await onLookup(q))
    } catch (e) {
      setResult(null)
      toast.error(e instanceof Error ? e.message : "查询失败")
    } finally {
      setBusy(false)
    }
  }

  function doLookup() {
    lookup(kw)
  }

  // 外部预置账号（如会员管理页点「通道」按钮）：自动填入并立即查询
  useEffect(() => {
    if (presetKeyword) {
      setKw(presetKeyword)
      lookup(presetKeyword)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetKeyword])

  async function doGrant() {
    if (!result) return
    setBusy(true)
    try {
      await onGrant(result.user.username || kw.trim(), grantNote.trim() || undefined)
      setGrantOpen(false)
      setGrantNote("")
      setResult(await onLookup(result.user.username))
      onChanged()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "加绑失败")
    } finally {
      setBusy(false)
    }
  }

  async function doRelease(item: UserRhKey) {
    const busyChannel = (item.inflight || 0) > 0
    if (busyChannel) {
      const ok = window.confirm(`通道 ${item.key_prefix} 当前有 ${item.inflight} 个进行中的任务，释放可能打断任务。确定强制释放吗？`)
      if (!ok) return
    }
    try {
      await onRelease(item.id, busyChannel)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "释放失败")
      return
    }
    if (result) setResult(await onLookup(result.user.username))
    onChanged()
  }

  return (
    <div className="rounded-xl border border-primary/30 bg-gradient-to-r from-primary/5 via-card to-card p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
          <UserCog className="w-4 h-4" />
        </div>
        <div>
          <div className="text-sm font-semibold text-foreground">会员通道绑定</div>
          <div className="text-xs text-muted-foreground">输入用户名 / 邮箱 / 用户 ID，查看并手动增删该会员名下的通道</div>
        </div>
      </div>
      <div className="flex gap-2">
        <Input
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") doLookup()
          }}
          placeholder="例如 ceshi001 / 253012043@qq.com"
          className="h-9"
        />
        <Button variant="outline" size="sm" className="h-9 shrink-0" onClick={doLookup} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4 mr-1" />}查询
        </Button>
      </div>

      {result && (
        <div className="mt-3 rounded-lg border border-border bg-card/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="text-sm">
              <span className="font-semibold text-foreground">{result.user.username || "—"}</span>
              <span className="ml-2 text-xs text-muted-foreground">{result.user.email}</span>
            </div>
            <div className="flex items-center gap-2">
              <Badge className="bg-primary/15 text-primary border-0">名下 {result.count} 把</Badge>
              <Button size="sm" className="h-7 bg-primary text-primary-foreground text-xs" onClick={() => setGrantOpen(true)} disabled={busy}>
                <Plus className="h-3.5 w-3.5 mr-1" />加绑空闲通道
              </Button>
              {onGrantExternal && (
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setExtOpen(true)} disabled={busy}>
                  <KeyRound className="h-3.5 w-3.5 mr-1" />录入站外 Key
                </Button>
              )}
            </div>
          </div>
          {result.items.length === 0 ? (
            <div className="text-xs text-muted-foreground py-3 text-center">该账号名下暂无通道（免费档自动保留 1 把，可点右上角手动加绑）</div>
          ) : (
            <div className="divide-y divide-border/60">
              {result.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-foreground">{it.key_prefix}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {it.assigned_at ? new Date(it.assigned_at).toLocaleString("zh-CN", { hour12: false }) : "—"}
                      {it.remark ? ` ｜${it.remark}` : ""}
                    </div>
                    {testMap[it.id] && !testMap[it.id].running && testMap[it.id].verdict && (
                      <div className={`text-[11px] mt-0.5 ${VERDICT_META[testMap[it.id].verdict || ""]?.cls || "text-muted-foreground"}`}>
                        {VERDICT_META[testMap[it.id].verdict || ""]?.label || testMap[it.id].verdict}
                        {testMap[it.id].message ? `：${testMap[it.id].message}` : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {(it.inflight || 0) > 0 && (
                      <Badge variant="outline" className="text-primary border-primary/40 text-[11px]">在途 {it.inflight}</Badge>
                    )}
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary hover:text-primary" onClick={() => runTest(it)} disabled={busy || testMap[it.id]?.running}>
                      {testMap[it.id]?.running ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5 mr-1" />}验证
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => doRelease(it)}>
                      <Unlock className="h-3.5 w-3.5 mr-1" />释放
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Dialog open={grantOpen} onOpenChange={setGrantOpen}>
        <DialogContent className="max-w-md w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" />
              为 {result?.user.username} 加绑通道
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">将从空闲池中取最早入池的一把 Key 绑定到该账号，绑定后立即按该账号自己的通道请求上游。</p>
            <Input
              value={grantNote}
              onChange={(e) => setGrantNote(e.target.value)}
              placeholder="备注（可选，如：黄金会员通道｜后台手动绑定）"
              className="h-9"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrantOpen(false)} disabled={busy}>取消</Button>
            <Button className="bg-primary text-primary-foreground" onClick={doGrant} disabled={busy}>
              {busy ? "处理中…" : "确认加绑"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={extOpen} onOpenChange={(o) => { if (!busy) setExtOpen(o) }}>
        <DialogContent className="max-w-md w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              录入站外 Key 并绑定给 {result?.user.username}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              直接粘贴一把新的上游 Key（无需先导入空闲池），保存后它会立刻以「已分配」状态挂到该会员名下并生效。重复录入同一把 Key 会自动识别，不会重复创建。
            </p>
            <Textarea
              value={extKey}
              onChange={(e) => setExtKey(e.target.value)}
              placeholder="粘贴 Key（单独一行）"
              className="min-h-[72px] font-mono text-xs"
            />
            <Input
              value={extNote}
              onChange={(e) => setExtNote(e.target.value)}
              placeholder="备注（可选，如：新渠道采购批次A）"
              className="h-9"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExtOpen(false)} disabled={busy}>取消</Button>
            <Button className="bg-primary text-primary-foreground" onClick={doGrantExternal} disabled={busy}>
              {busy ? "处理中…" : "录入并绑定"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export type RhPoolItem = {
  id: string
  key_prefix: string
  status: "free" | "assigned" | "disabled" | string
  status_label?: string
  assigned_to?: string
  assigned_user?: string
  assigned_at?: string
  remark?: string
  note?: string
  upstream_base?: string
  upstream_cn?: string
  inflight?: number
  created?: string
}

// 2026-11-18：因豆芽余额不足被自动退回、等待管理员重新配置的空闲通道
function isBalRelease(r: RhPoolItem) {
  return r.status === "free" && `${r.remark || ""} ${r.note || ""}`.includes("余额不足自动退回")
}

const UPSTREAM_BADGE: Record<string, string> = {
  "贰春平台": "bg-primary/15 text-primary border-primary/30",
  "全能渠道": "bg-secondary text-secondary-foreground border-border",
  "RH 中国站": "bg-accent text-accent-foreground border-border",
  "RH 国际站": "bg-muted text-muted-foreground border-border",
}

export function RhPoolTab({
  items, total, free, assigned, disabled = 0, reclaim = 0, loading,
  page, pageSize, onPageChange,
  statusFilter, onStatusChange,
  onImport, onRelease, onDelete, onDisable, onEnable, onReload,
  onLookupUser, onGrantKey, onAssignKey, onGrantExternal, onRebindOriginal,
  compact = false,
}: {
  items: RhPoolItem[]
  total: number
  free: number
  assigned: number
  disabled?: number
  reclaim?: number
  loading: boolean
  page: number
  pageSize: number
  onPageChange: (p: number) => void
  statusFilter: "all" | "free" | "assigned" | "disabled" | "reclaim"
  onStatusChange: (s: "all" | "free" | "assigned" | "disabled" | "reclaim") => void
  onImport: (keys: string, upstream?: string, remark?: string) => Promise<unknown>
  onRelease: (id: string, force?: boolean) => Promise<unknown>
  onDelete: (id: string) => Promise<unknown>
  onDisable?: (id: string) => Promise<unknown>
  onEnable?: (id: string) => Promise<unknown>
  onReload: () => void
  onLookupUser?: (keyword: string) => Promise<UserBindResult>
  onGrantKey?: (user: string, note?: string) => Promise<unknown>
  onAssignKey?: (id: string, user: string, note?: string) => Promise<unknown>
  onGrantExternal?: (user: string, keyValue: string, note?: string) => Promise<unknown>
  onRebindOriginal?: (id: string) => Promise<unknown>
  compact?: boolean
}) {
  const [rebindingId, setRebindingId] = useState<string | null>(null)

  async function doRebindOriginal(id: string) {
    setRebindingId(id)
    try {
      await onRebindOriginal?.(id)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "绑回失败")
    } finally {
      setRebindingId(null)
    }
  }
  const [importOpen, setImportOpen] = useState(false)
  const [bulkText, setBulkText] = useState("")
  const [bulkUpstream, setBulkUpstream] = useState("")
  const [bulkNote, setBulkNote] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [assignTarget, setAssignTarget] = useState<{ id: string; prefix: string } | null>(null)
  const [assignUser, setAssignUser] = useState("")
  const [assignNote, setAssignNote] = useState("")
  const [assigning, setAssigning] = useState(false)
  const [testMap, setTestMap] = useState<Record<string, KeyTestResult>>({})
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  async function runTest(r: RhPoolItem) {
    setTestMap((m) => ({ ...m, [r.id]: { running: true } }))
    try {
      const t = await rhTestKey(r.id)
      setTestMap((m) => ({ ...m, [r.id]: { verdict: t.verdict, message: t.message } }))
      if (t.verdict === "key_valid") toast.success(`通道 ${r.key_prefix}：${t.message}`)
      else toast.error(`通道 ${r.key_prefix}：${t.message}`)
    } catch (e) {
      setTestMap((m) => ({ ...m, [r.id]: { verdict: "unreachable", message: e instanceof Error ? e.message : "验证失败" } }))
      toast.error(e instanceof Error ? e.message : "验证失败")
    }
  }

  async function submitAssign() {
    if (!assignTarget) return
    const u = assignUser.trim()
    if (!u) {
      toast.error("请输入要绑定的会员用户名 / 邮箱 / 用户 ID")
      return
    }
    setAssigning(true)
    try {
      await onAssignKey?.(assignTarget.id, u, assignNote.trim() || undefined)
      setAssignTarget(null)
      setAssignUser("")
      setAssignNote("")
      onReload()
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "绑定失败")
    } finally {
      setAssigning(false)
    }
  }

  async function submitImport() {
    const lines = bulkText.split(/[\s,;\n\r\t]+/).map((s) => s.trim()).filter(Boolean)
    if (!lines.length) {
      toast.error("请粘贴至少一个 RH Key")
      return
    }
    setSubmitting(true)
    try {
      await onImport(lines.join("\n"), bulkUpstream || undefined, bulkNote.trim() || undefined)
      setBulkText("")
      setBulkUpstream("")
      setBulkNote("")
      setImportOpen(false)
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "导入失败")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRowRelease(id: string) {
    try {
      await onRelease(id)
    } catch (e) {
      const msg = e instanceof Error ? e.message : "释放失败"
      if (/进行中|channel_busy/.test(msg)) {
        const ok = window.confirm(`${msg}。确定强制释放吗？`)
        if (!ok) return
        await onRelease(id, true)
      } else {
        toast.error(msg)
      }
    }
  }

  function statusBadge(r: RhPoolItem) {
    const st = r.status
    if (st === "free")
      return (
        <div className="flex items-center gap-1">
          <Badge className="bg-primary/15 text-primary border-0">空闲</Badge>
          {isBalRelease(r) && (
            <Badge variant="outline" className="text-[11px] border-primary/50 text-primary">待重新配置</Badge>
          )}
        </div>
      )
    if (st === "assigned") return <Badge variant="secondary" className="bg-muted text-muted-foreground">已分配</Badge>
    if (st === "disabled") return <Badge variant="outline" className="text-destructive border-destructive/40">已禁用</Badge>
    return <Badge variant="secondary">{st}</Badge>
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {!compact && (
        <div className="rounded-xl border border-primary/30 bg-gradient-to-r from-primary/10 via-card to-card p-4 flex items-center gap-3 shadow-sm">
          <div className="h-9 w-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-md">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">RH Key 池管理</div>
            <div className="text-xs text-muted-foreground">
              批量导入后，新用户注册会自动领取 1 个空闲 Key；调用上游时使用该用户自己的 Key
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-sm">
            <span className="text-muted-foreground">总数</span>
            <span className="ml-1.5 font-semibold text-foreground">{total}</span>
          </div>
          <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm">
            <span className="text-muted-foreground">空闲</span>
            <span className="ml-1.5 font-semibold text-primary">{free}</span>
          </div>
          <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm">
            <span className="text-muted-foreground">已分配</span>
            <span className="ml-1.5 font-semibold text-foreground">{assigned}</span>
          </div>
          <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm">
            <span className="text-muted-foreground">已禁用</span>
            <span className="ml-1.5 font-semibold text-destructive">{disabled}</span>
          </div>
          <button
            type="button"
            onClick={() => onStatusChange(statusFilter === "reclaim" ? "all" : "reclaim")}
            className={
              "rounded-lg border px-3 py-1.5 text-sm transition-colors " +
              (statusFilter === "reclaim"
                ? "border-primary bg-primary/10"
                : reclaim > 0
                  ? "border-primary/40 bg-card hover:bg-primary/5"
                  : "border-border bg-card")
            }
            title="因豆芽余额不足被自动退回、等待重新配置会员的通道，点击筛选"
          >
            <span className="text-muted-foreground">待重新配置</span>
            <span className="ml-1.5 font-semibold text-primary">{reclaim}</span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value as "all" | "free" | "assigned" | "disabled" | "reclaim")}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="all">全部</option>
            <option value="free">空闲</option>
            <option value="assigned">已分配</option>
            <option value="disabled">已禁用</option>
            <option value="reclaim">待重新配置</option>
          </select>
          <Button variant="outline" size="sm" onClick={onReload} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />刷新
          </Button>
          <Button size="sm" className="bg-primary text-primary-foreground" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4 mr-1" />批量导入
          </Button>
        </div>
      </div>

      {!compact && onLookupUser && onGrantKey && (
        <MemberBindPanel
          onLookup={onLookupUser}
          onGrant={onGrantKey}
          onRelease={onRelease}
          onGrantExternal={onGrantExternal}
          onChanged={onReload}
        />
      )}

      {statusFilter === "reclaim" && !compact && (
        <div className="rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
          以下通道因会员豆芽余额不足被系统自动退回：会员充值后，点该行「一键绑回」即可原样绑回原主人（也可用「绑定会员」改绑他人）；未绑回前该会员调用会看到「请联系管理员重新配置」的提示。
        </div>
      )}

      <div className="rounded-xl border border-border bg-card overflow-hidden overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Key 预览</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>渠道归属</TableHead>
              <TableHead>分配给</TableHead>
              <TableHead>分配时间</TableHead>
              <TableHead>备注</TableHead>
              <TableHead className="w-44 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">加载中…</TableCell></TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-40 text-center">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <Inbox className="h-8 w-8 text-muted-foreground/50" />
                    <div className="text-sm">暂无 RH Key，点右上角批量导入（每行一个）</div>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-xs">
                  {r.key_prefix}
                  {testMap[r.id] && !testMap[r.id].running && testMap[r.id].verdict && (
                    <div className={`mt-0.5 font-sans text-[11px] ${VERDICT_META[testMap[r.id].verdict || ""]?.cls || "text-muted-foreground"}`}>
                      {VERDICT_META[testMap[r.id].verdict || ""]?.label || testMap[r.id].verdict}
                    </div>
                  )}
                </TableCell>
                <TableCell>{statusBadge(r)}</TableCell>
                <TableCell>
                  {r.upstream_cn && r.upstream_cn !== "未归类" ? (
                    <Badge variant="outline" className={"text-[11px] " + (UPSTREAM_BADGE[r.upstream_cn] || "bg-muted text-muted-foreground border-border")}>
                      {r.upstream_cn}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">未归类</span>
                  )}
                </TableCell>
                <TableCell className="text-sm text-foreground">{r.assigned_user || r.assigned_to || "—"}</TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                  {r.assigned_at ? new Date(r.assigned_at).toLocaleString("zh-CN", { hour12: false }) : "—"}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground max-w-[160px] truncate">
                  {r.remark || r.note || "—"}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary hover:text-primary" onClick={() => runTest(r)} disabled={testMap[r.id]?.running}>
                      {testMap[r.id]?.running ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5 mr-1" />}验证
                    </Button>
                    {r.status === "assigned" && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => handleRowRelease(r.id)}>
                        <Unlock className="h-3.5 w-3.5 mr-1" />释放
                      </Button>
                    )}
                    {isBalRelease(r) && onRebindOriginal && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary hover:text-primary" onClick={() => doRebindOriginal(r.id)} disabled={rebindingId === r.id} title="把这把通道绑回退回前的原会员">
                        {rebindingId === r.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5 mr-1" />}一键绑回
                      </Button>
                    )}
                    {r.status === "free" && onAssignKey && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary hover:text-primary" onClick={() => setAssignTarget({ id: r.id, prefix: r.key_prefix })}>
                        <UserCog className="h-3.5 w-3.5 mr-1" />绑定会员
                      </Button>
                    )}
                    {r.status === "free" && onDisable && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onDisable(r.id)}>
                        <Ban className="h-3.5 w-3.5 mr-1" />禁用
                      </Button>
                    )}
                    {r.status === "disabled" && onEnable && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onEnable(r.id)}>
                        <CircleCheck className="h-3.5 w-3.5 mr-1" />启用
                      </Button>
                    )}
                    {(r.status === "free" || r.status === "disabled") && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive hover:text-destructive" onClick={() => onDelete(r.id)}>
                        <Trash2 className="h-3.5 w-3.5 mr-1" />删除
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">共 {total} 条，第 {page}/{totalPages} 页</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>上一页</Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>下一页</Button>
          </div>
        </div>
      )}

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-lg w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              批量导入 RH Key
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              从 RunningHub 企业后台复制 Key，每行一个粘贴到下方（也支持逗号/空格分隔）。重复 Key 会自动跳过。导入后状态为「空闲」，新用户注册时自动领取。
            </p>
            <div className="space-y-1">
              <div className="text-xs font-medium text-muted-foreground">这批 Key 属于哪个上游（可选）</div>
              <div className="flex items-center gap-2 flex-wrap">
                {[
                  { v: "", t: "自动识别" },
                  { v: "国际站RH", t: "RH 国际站" },
                  { v: "中国站RH", t: "RH 中国站" },
                  { v: "全能渠道", t: "全能渠道" },
                  { v: "贰春平台", t: "贰春平台" },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => setBulkUpstream(o.v)}
                    className={
                      "rounded-full px-3 py-1 text-xs border transition-colors " +
                      (bulkUpstream === o.v
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:text-card-foreground")
                    }
                  >
                    {o.t}
                  </button>
                ))}
              </div>
            </div>
            <Textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"在这里粘贴多个 Key，每行一个\n支持 32 位或 64 位格式的 Key\n..."}
              className="min-h-[200px] font-mono text-xs"
            />
            <Input
              value={bulkNote}
              onChange={(e) => setBulkNote(e.target.value)}
              placeholder="备注（可选，如：10月采购批次A）"
              className="h-9"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)} disabled={submitting}>取消</Button>
            <Button className="bg-primary text-primary-foreground" onClick={submitImport} disabled={submitting}>
              {submitting ? "导入中…" : "开始导入"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!assignTarget} onOpenChange={(o) => { if (!o) { setAssignTarget(null); setAssignUser(""); setAssignNote("") } }}>
        <DialogContent className="max-w-md w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCog className="h-5 w-5 text-primary" />
              绑定通道 {assignTarget?.prefix} 给会员
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              输入会员的用户名 / 邮箱 / 用户 ID，这把空闲通道将立即绑定到该会员名下；会员用自己的豆芽 Key 调用时会自动走名下通道。同一会员可以绑定多把。
            </p>
            <Input
              value={assignUser}
              onChange={(e) => setAssignUser(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submitAssign() }}
              placeholder="用户名 / 邮箱 / 用户 ID"
              className="h-9"
            />
            <Input
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              placeholder="备注（可选，如：黄金会员专属通道）"
              className="h-9"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setAssignTarget(null); setAssignUser(""); setAssignNote("") }} disabled={assigning}>取消</Button>
            <Button className="bg-primary text-primary-foreground" onClick={submitAssign} disabled={assigning}>
              {assigning ? "绑定中…" : "确认绑定"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
