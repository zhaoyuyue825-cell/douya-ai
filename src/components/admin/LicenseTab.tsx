import { useCallback, useEffect, useRef, useState } from "react"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RefreshCw, Plus, Copy, Ticket, Unlink, Ban, Trash2, Eraser, UserCog } from "lucide-react"
import { toast } from "sonner"
import { getPocketBaseUrl } from "@/lib/pb"
import { MemberBindPanel, type UserBindResult } from "./RhPoolTab"

type LicenseStatus = "unused" | "active" | "expired" | "revoked"

type LicenseTier = "gold" | "platinum" | "diamond"

type LicenseItem = {
  id: string
  code: string
  note: string
  tier?: LicenseTier | string
  duration: string
  generated_at: string
  activated_at: string
  expires_at: string
  revoked_at: string
  last_unbound_at: string
  machine_id: string
  owner_user: string
  owner_name: string
  unbind_count: number
  status: LicenseStatus
}

const DURATION_LABEL: Record<string, string> = {
  "1d": "1 天",
  "1w": "1 周",
  "1m": "1 个月",
  "1y": "1 年",
}

const TIER_META: Record<string, { label: string; concurrency: number; upstreamApis: number; cls: string }> = {
  gold: { label: "黄金", concurrency: 20, upstreamApis: 4, cls: "bg-primary/10 text-primary border-primary/30" },
  // 历史档位（权益已统一归一到黄金，仅旧记录里还会出现徽章）
  platinum: { label: "黄金", concurrency: 20, upstreamApis: 4, cls: "bg-primary/10 text-primary border-primary/30" },
  diamond: { label: "黄金", concurrency: 20, upstreamApis: 4, cls: "bg-primary/10 text-primary border-primary/30" },
}

function getTierMeta(tier?: string) {
  return TIER_META[tier || ""] || { label: tier || "未识别", concurrency: 0, upstreamApis: 0, cls: "bg-muted text-muted-foreground border-border" }
}

function tierFromNote(note: string) {
  // 现在只有黄金一档；历史白金/钻石码在列表中统一按黄金展示
  const tierMatch = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/)
  if (tierMatch) return "gold"
  const nameMatch = note.match(/(?:会员等级[：:]\s*)?(黄金|白金|钻石)(?:会员)?/)
  return nameMatch ? "gold" : undefined
}

function getItemTier(item: LicenseItem) {
  return item.tier || tierFromNote(item.note)
}


const STATUS_META: Record<LicenseStatus, { label: string; cls: string }> = {
  unused: { label: "未使用", cls: "bg-muted text-foreground/70 border-border" },
  active: { label: "使用中", cls: "bg-primary/15 text-primary border-primary/20" },
  expired: { label: "已到期", cls: "bg-muted text-muted-foreground border-border" },
  revoked: { label: "已作废", cls: "bg-destructive/15 text-destructive border-destructive/30" },
}

function fmtTime(s: string) {
  if (!s) return "-"
  try {
    return new Date(s).toLocaleString("zh-CN")
  } catch {
    return s
  }
}

async function licenseFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${getPocketBaseUrl()}${path}`, {
    ...opts,
    cache: "no-store",
    headers: {
      "x-admin-password": localStorage.getItem("admin_pwd") || "",
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data?.ok) {
    throw new Error(data?.message || data?.error || `请求失败 (${res.status})`)
  }
  return data as T
}

export function LicenseTab() {
  const [items, setItems] = useState<LicenseItem[]>([])
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [statusFilter, setStatusFilter] = useState<"all" | LicenseStatus>("all")

  const [genOpen, setGenOpen] = useState(false)
  const [genCount, setGenCount] = useState("1")
  const [genDuration, setGenDuration] = useState("1m")
  const [genTier, setGenTier] = useState<LicenseTier>("gold")
  const [genNote, setGenNote] = useState("")
  const [generating, setGenerating] = useState(false)
  const [genResult, setGenResult] = useState<string[]>([])

  const [actionTarget, setActionTarget] = useState<LicenseItem | null>(null)
  const [actionKind, setActionKind] = useState<"revoke" | "unbind" | "delete" | null>(null)
  const [acting, setActing] = useState(false)

  const [purgeOpen, setPurgeOpen] = useState(false)
  const [purging, setPurging] = useState(false)

  // 会员上游通道绑定（复用 RH 池的绑定能力；preset 用于列表行一键带入账号）
  const [bindPreset, setBindPreset] = useState<{ name: string; seq: number } | null>(null)
  const bindPanelRef = useRef<HTMLDivElement | null>(null)

  const rhLookup = useCallback(async (keyword: string) => {
    return await licenseFetch<UserBindResult>(`/api/admin/rh-keys/by-user?${new URLSearchParams({ user: keyword }).toString()}`)
  }, [])
  const rhGrant = useCallback(async (user: string, note?: string) => {
    const d = await licenseFetch<{ ok: boolean; key_prefix: string; assigned_user: string }>("/api/admin/rh-keys/grant", {
      method: "POST",
      body: JSON.stringify({ user, note: note || "管理员手动绑定" }),
    })
    toast.success(`已为 ${d.assigned_user} 加绑通道 ${d.key_prefix}`)
    return d
  }, [])
  const rhRelease = useCallback(async (id: string, force = false) => {
    const d = await licenseFetch<{ ok: boolean }>(`/api/admin/rh-keys/${id}/release`, {
      method: "POST",
      body: JSON.stringify({ force }),
    })
    toast.success("通道已释放回池")
    return d
  }, [])

  const rhGrantExternal = useCallback(async (user: string, keyValue: string, note?: string) => {
    const d = await licenseFetch<{ ok: boolean; key_prefix: string; assigned_user: string; created: boolean }>("/api/admin/rh-keys/grant-external", {
      method: "POST",
      body: JSON.stringify({ user, key: keyValue, note: note || "管理员录入站外 Key" }),
    })
    toast.success(d.created ? `已录入新通道 ${d.key_prefix} 并绑定给 ${d.assigned_user}` : `该 Key 已在池中，已重新绑定给 ${d.assigned_user}`)
    return d
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = statusFilter === "all" ? "" : `?status=${statusFilter}`
      const d = await licenseFetch<{ ok: boolean; items: LicenseItem[]; total: number; counts: Record<string, number> }>(`/api/admin/licenses${qs}`)
      setItems(d.items || [])
      setTotal(d.total || 0)
      setCounts(d.counts || {})
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "加载注册码失败")
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    load()
  }, [load])

  const filterTabs: Array<{ key: "all" | LicenseStatus; label: string }> = [
    { key: "all", label: "全部" },
    { key: "unused", label: "未使用" },
    { key: "active", label: "使用中" },
    { key: "expired", label: "已到期" },
    { key: "revoked", label: "已作废" },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">会员注册码管理</h2>
        <p className="text-sm text-muted-foreground mt-1">生成并管理黄金会员注册码（20 线并发 · 4 个上游通道）；管理员解绑不扣用户余额</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(["unused", "active", "expired", "revoked"] as LicenseStatus[]).map((s) => (
          <Card key={s} className="border-border/60 shadow-sm">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">{STATUS_META[s].label}</div>
              <div className="text-2xl font-bold mt-1">{counts[s] ?? 0}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div ref={bindPanelRef}>
        <MemberBindPanel
          key={bindPreset ? `${bindPreset.name}#${bindPreset.seq}` : "manual"}
          presetKeyword={bindPreset?.name}
          onLookup={rhLookup}
          onGrant={rhGrant}
          onRelease={rhRelease}
          onGrantExternal={rhGrantExternal}
          onChanged={() => {}}
        />
      </div>

      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Ticket className="w-4 h-4 text-primary" />
            会员注册码列表
          </CardTitle>
          <div className="flex gap-2">
            {(counts.revoked ?? 0) > 0 && (
              <Button
                variant="outline"
                className="text-destructive hover:bg-destructive/10 hover:border-destructive/40"
                onClick={() => setPurgeOpen(true)}
              >
                <Eraser className="w-4 h-4 mr-1" />清空已作废（{counts.revoked}）
              </Button>
            )}
            <Button onClick={() => { setGenOpen(true); setGenCount("1"); setGenDuration("1m"); setGenTier("gold"); setGenNote(""); setGenResult([]) }} className="bg-primary text-primary-foreground">
              <Plus className="w-4 h-4 mr-1" />生成会员码
            </Button>
            <Button variant="outline" size="icon" onClick={load} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="flex flex-wrap gap-2 px-4 pt-3">
            {filterTabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setStatusFilter(t.key)}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                  statusFilter === t.key
                    ? "bg-primary/10 text-primary font-medium ring-1 ring-primary/20"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto table-responsive mt-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>注册码</TableHead>
                  <TableHead>会员等级</TableHead>
                  <TableHead>有效期</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="hidden sm:table-cell">归属账号</TableHead>
                  <TableHead className="hidden md:table-cell">绑定电脑</TableHead>
                  <TableHead className="hidden lg:table-cell">到期时间</TableHead>
                  <TableHead className="hidden xl:table-cell">备注</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">加载中…</TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">没有会员注册码，点击右上角生成</TableCell>
                  </TableRow>
                ) : (
                  items.map((it) => {
                    const meta = STATUS_META[it.status] || STATUS_META.unused
                    const tierMeta = getTierMeta(getItemTier(it))
                    return (
                      <TableRow key={it.id}>
                        <TableCell>
                          <button
                            onClick={() => { navigator.clipboard.writeText(it.code).then(() => toast.success("注册码已复制")).catch(() => toast.error("复制失败")) }}
                            className="font-mono text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1"
                            title="点击复制"
                          >
                            {it.code}
                            <Copy className="w-3 h-3 opacity-60" />
                          </button>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant="outline" className={tierMeta.cls}>{tierMeta.label}</Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{DURATION_LABEL[it.duration] || it.duration}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={meta.cls}>{meta.label}</Badge>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-sm">{it.owner_name || "-"}</TableCell>
                        <TableCell className="hidden md:table-cell text-xs text-muted-foreground max-w-[160px] truncate" title={it.machine_id}>
                          {it.machine_id || "-"}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell text-xs text-muted-foreground whitespace-nowrap">{fmtTime(it.expires_at)}</TableCell>
                        <TableCell className="hidden xl:table-cell text-xs text-muted-foreground max-w-[160px] truncate" title={it.note}>{it.note || "-"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {(it.owner_name || it.owner_user) && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-primary hover:bg-primary/10 hover:border-primary/40"
                                title="管理该会员名下的上游通道（绑定 / 释放）"
                                onClick={() => {
                                  const name = it.owner_name || it.owner_user
                                  setBindPreset((prev) => ({ name, seq: (prev?.seq || 0) + 1 }))
                                  bindPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                                }}
                              >
                                <UserCog className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {it.status === "active" && it.machine_id && (
                              <Button size="sm" variant="outline" title="强制解绑" onClick={() => { setActionTarget(it); setActionKind("unbind") }}>
                                <Unlink className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {it.status !== "revoked" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive hover:bg-destructive/10 hover:border-destructive/40"
                                title="作废"
                                onClick={() => { setActionTarget(it); setActionKind("revoke") }}
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/40"
                              title="永久删除"
                              onClick={() => { setActionTarget(it); setActionKind("delete") }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">共 {total} 条</div>
        </CardContent>
      </Card>

      <Dialog open={genOpen} onOpenChange={(o) => { setGenOpen(o); if (!o) setGenResult([]) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{genResult.length ? "会员注册码生成成功" : "生成会员注册码"}</DialogTitle>
            <DialogDescription>
              {genResult.length ? "请立即复制保存，关闭后仍可在列表中查看。" : "选择会员等级后生成注册码，首次激活时开始计时并绑定电脑。"}
            </DialogDescription>
          </DialogHeader>
          {genResult.length ? (
            <div className="space-y-3 py-2">
              <div className="rounded-lg border border-dashed border-primary/40 bg-primary/5 p-3 max-h-64 overflow-y-auto space-y-1.5">
                {genResult.map((c) => (
                  <div key={c} className="flex items-center justify-between gap-2">
                    <code className="font-mono text-sm font-semibold text-primary">{c}</code>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { navigator.clipboard.writeText(c).then(() => toast.success("已复制")).catch(() => toast.error("复制失败")) }}>
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button variant="outline" className="w-full" onClick={() => { navigator.clipboard.writeText(genResult.join("\n")).then(() => toast.success(`已复制全部 ${genResult.length} 个`)).catch(() => toast.error("复制失败")) }}>
                <Copy className="w-4 h-4 mr-1" />一键复制全部
              </Button>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>生成数量</Label>
                  <Input type="number" min={1} max={100} value={genCount} onChange={(e) => setGenCount(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>有效期</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={genDuration}
                    onChange={(e) => setGenDuration(e.target.value)}
                  >
                    <option value="1d">1 天</option>
                    <option value="1w">1 周</option>
                    <option value="1m">1 个月</option>
                    <option value="1y">1 年</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>会员等级</Label>
                <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">
                  <span className="font-semibold text-primary">黄金会员</span>
                  <span className="ml-2 text-muted-foreground">20 线并发 · 4 个上游 API 通道</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>备注（可选）</Label>
                <Input value={genNote} onChange={(e) => setGenNote(e.target.value)} placeholder="例如：发给某某客户 / 某批次" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setGenOpen(false)}>{genResult.length ? "完成" : "取消"}</Button>
            {!genResult.length && (
              <Button
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
                disabled={generating || !(Number(genCount) > 0)}
                onClick={async () => {
                  setGenerating(true)
                  try {
                    const d = await licenseFetch<{ ok: boolean; codes: string[] }>("/api/admin/licenses/generate", {
                      method: "POST",
                      body: JSON.stringify({ count: Number(genCount), duration: genDuration, tier: genTier, note: genNote }),
                    })
                    setGenResult(d.codes || [])
                    toast.success(`已生成 ${d.codes?.length || 0} 个注册码`)
                    load()
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "生成失败")
                  } finally {
                    setGenerating(false)
                  }
                }}
              >
                {generating ? "生成中…" : "生成"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!actionTarget && !!actionKind} onOpenChange={(o) => { if (!o) { setActionTarget(null); setActionKind(null) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionKind === "revoke" ? "作废注册码" : actionKind === "unbind" ? "强制解绑电脑" : "永久删除注册码"}
            </DialogTitle>
            <DialogDescription>
              {actionKind === "revoke" ? (
                <>确认作废注册码 <code className="font-mono text-primary">{actionTarget?.code}</code>？作废后该码立即失效，已激活的设备无法继续使用。</>
              ) : actionKind === "unbind" ? (
                <>确认解除注册码 <code className="font-mono text-primary">{actionTarget?.code}</code> 与电脑 <span className="text-foreground font-medium">{actionTarget?.machine_id}</span> 的绑定？管理员解绑不扣用户余额，解绑后该码可在有效期内重新绑定。</>
              ) : (
                <>确认永久删除注册码 <code className="font-mono text-primary">{actionTarget?.code}</code>？此操作从数据库中彻底移除，<span className="text-destructive font-medium">不可恢复</span>。正在使用中的注册码需先作废或解绑。</>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setActionTarget(null); setActionKind(null) }}>取消</Button>
            <Button
              variant={actionKind === "unbind" ? "default" : "destructive"}
              className={actionKind === "unbind" ? "bg-primary hover:bg-primary/90 text-primary-foreground" : ""}
              disabled={acting}
              onClick={async () => {
                if (!actionTarget || !actionKind) return
                setActing(true)
                try {
                  const path =
                    actionKind === "revoke" ? "/api/admin/licenses/revoke"
                    : actionKind === "unbind" ? "/api/admin/licenses/unbind"
                    : "/api/admin/licenses/delete"
                  await licenseFetch(path, { method: "POST", body: JSON.stringify({ code: actionTarget.code }) })
                  toast.success(actionKind === "revoke" ? "已作废" : actionKind === "unbind" ? "已解绑" : "已删除")
                  setActionTarget(null)
                  setActionKind(null)
                  load()
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "操作失败")
                } finally {
                  setActing(false)
                }
              }}
            >
              {acting ? "处理中…" : actionKind === "revoke" ? "确认作废" : actionKind === "unbind" ? "确认解绑" : "确认删除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={purgeOpen} onOpenChange={(o) => { if (!purging) setPurgeOpen(o) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>清空所有已作废的注册码</DialogTitle>
            <DialogDescription>
              将永久删除当前 <span className="text-destructive font-medium">{counts.revoked ?? 0}</span> 个已作废的注册码，
              从数据库中彻底移除，<span className="text-destructive font-medium">不可恢复</span>。
              使用中、未使用、已到期的注册码不受影响。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPurgeOpen(false)} disabled={purging}>取消</Button>
            <Button
              variant="destructive"
              disabled={purging}
              onClick={async () => {
                setPurging(true)
                try {
                  const d = await licenseFetch<{ ok: boolean; deleted: number; skipped: number }>("/api/admin/licenses/batch-delete", {
                    method: "POST",
                    body: JSON.stringify({ status: "revoked" }),
                  })
                  toast.success(`已删除 ${d.deleted} 个已作废注册码${d.skipped ? `，跳过 ${d.skipped} 个使用中` : ""}`)
                  setPurgeOpen(false)
                  load()
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "批量删除失败")
                } finally {
                  setPurging(false)
                }
              }}
            >
              {purging ? "删除中…" : "确认清空"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
