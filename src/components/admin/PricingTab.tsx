import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import { Pencil, RotateCcw, Search, RefreshCw, Tag, PowerOff } from "lucide-react"
import { toast } from "sonner"
import { fetchPublicModelsFull, type ModelInfo } from "@/lib/api"
import type { PricingOverride } from "@/pages/Admin/useAdmin"

type Row = {
  slug: string
  cn: string
  kind: "image" | "video" | "text" | string
  unit: string
  defaultPrice: number
  override?: PricingOverride
  offline: boolean
}

function kindLabel(k: string) {
  if (k === "image") return "图片"
  if (k === "video") return "视频"
  if (k === "text") return "文本"
  return k
}

function isTextRow(r: Row) {
  return r.kind === "text" || r.unit === "token"
}

// 计费单位以模型目录回传的 billing.unit 为准：视频类同时存在「按秒」与「按次」两种
// （如 Seedance 2.5 特价按次、2.0 漫剧特价就是视频但按次收费）
// 语言单价对外一律「元/百万 Token」（与上游报价同口径，避免记错 1000 倍）；
// 存储与结算内部仍是 元/千token。×1000 展示、÷1000 保存全部在这两个小函数里完成。
const K2M = (v: number) => Math.round(v * 1000 * 1e6) / 1e6
const M2K = (v: string): number => {
  const n = Number(v)
  return isFinite(n) && n > 0 ? Math.round((n / 1000) * 1e9) / 1e9 : 0
}
const fmtPerM = (v: number) => (v >= 10 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(4) : v.toFixed(6))

function billingLabel(r: Row): string {
  if (isTextRow(r)) return "按百万Token"
  if (r.unit === "second") return "按秒"
  if (r.kind === "image") return "按张"
  return "按次"
}

function effectivePrice(r: Row): string {
  const o = r.override
  if (o && !o.enabled) return "已下架"
  const fixed = !!o && o.pricing_mode === "fixed"
  if (isTextRow(r)) {
    const tin = fixed && o && o.text_in > 0 ? o.text_in : r.defaultPrice
    return `¥${fmtPerM(K2M(Number(tin)))}/百万tok`
  }
  if (r.unit === "second") {
    if (fixed && o) {
      if (o.sell_per_sec > 0) return `¥${o.sell_per_sec.toFixed(3)}/秒`
      if (o.sell_price > 0) return `¥${o.sell_price.toFixed(2)}/次`
    }
    return `¥${r.defaultPrice.toFixed(3)}/秒`
  }
  const tail = r.kind === "image" ? "/张" : "/次"
  if (fixed && o && o.sell_price > 0) return `¥${o.sell_price.toFixed(2)}${tail}`
  return `¥${r.defaultPrice.toFixed(2)}${tail}`
}

function StatusBadge({ r }: { r: Row }) {
  const o = r.override
  if (o && !o.enabled)
    return (
      <Badge variant="secondary" className="bg-destructive/10 text-destructive border-destructive/20">
        <PowerOff className="w-3 h-3 mr-1" />已下架
      </Badge>
    )
  if (o && o.pricing_mode === "fixed")
    return (
      <Badge className="bg-primary/15 text-primary border-primary/20">
        <Tag className="w-3 h-3 mr-1" />自定义
      </Badge>
    )
  return <Badge variant="outline" className="text-muted-foreground">默认价</Badge>
}

// 成功率徽标：绿≥90% / 琥珀70–89.9% / 红<70%；从未同步或零样本显示灰色「暂无数据」。
function RateBadge({ o }: { o?: PricingOverride }) {
  const tot = o?.total_count ?? 0
  const synced = !!o?.rate_synced_at
  const rate = o?.success_rate
  if (!o || !synced || tot === 0 || rate == null || rate < 0) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        暂无数据
      </Badge>
    )
  }
  const cls =
    rate >= 90
      ? "bg-[hsl(var(--success)/0.12)] text-[color:hsl(var(--success))] border-[color:hsl(var(--success)/0.25)]"
      : rate >= 70
        ? "bg-[hsl(var(--warning)/0.14)] text-[color:hsl(var(--warning))] border-[color:hsl(var(--warning)/0.3)]"
        : "bg-destructive/10 text-destructive border-destructive/20"
  const src = o.rate_source === "upstream" ? "上游渠道" : o.rate_source === "local_stats" ? "本地统计" : "未知来源"
  const tip = `成功率 ${rate.toFixed(1)}%（成功 ${o.success_count ?? 0} / 共 ${tot}）· 来源：${src} · 同步于 ${o.rate_synced_at}`
  return (
    <div title={tip} className="cursor-default">
      <Badge className={cls}>{rate.toFixed(1)}%</Badge>
      <div className="text-[10px] text-muted-foreground mt-0.5">样本 {tot}</div>
    </div>
  )
}

type EditState = {
  slug: string
  cn: string
  kind: string
  unit: string
  enabled: boolean
  sell_price: string
  sell_per_sec: string
  text_in: string
  text_out: string
  min_charge: string
}

export function PricingTab(props: {
  overrides: PricingOverride[]
  loading: boolean
  onReload: () => void
  onSave: (p: {
    slug: string
    kind?: string
    unit?: string
    cn_name?: string
    enabled: boolean
    pricing_mode: "fixed" | "auto"
    sell_price?: number
    sell_per_sec?: number
    text_in?: number
    text_out?: number
    min_charge?: number
  }) => Promise<void>
  onReset: (slug: string) => Promise<void>
  rateSyncing: boolean
  onSyncRates: () => Promise<{ ok: boolean; synced: number; upstream_supported: boolean; summary?: { with_data?: number; no_data?: number } }>
}) {
  const { overrides, loading, onReload, onSave, onReset, rateSyncing, onSyncRates } = props
  const [models, setModels] = useState<ModelInfo[]>([])
  const [modelsLoading, setModelsLoading] = useState(true)
  const [topTab, setTopTab] = useState<"all" | "image" | "video" | "text">("all")
  const [q, setQ] = useState("")
  const [showOffline, setShowOffline] = useState(false)
  const [cnMap, setCnMap] = useState<Record<string, string>>({})
  const [edit, setEdit] = useState<EditState | null>(null)
  const [saving, setSaving] = useState(false)
  // 行内改名：模型名旁铅笔 → 输入框，回车保存 / ESC 取消
  const [editSlug, setEditSlug] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [nameSaving, setNameSaving] = useState(false)

  useEffect(() => {
    let alive = true
    setModelsLoading(true)
    fetchPublicModelsFull()
      .then((full) => {
        if (!alive) return
        setModels(full.models)
        setCnMap(full.cnMap)
      })
      .catch(() => {
        if (alive) setModels([])
      })
      .finally(() => {
        if (alive) setModelsLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const rows = useMemo<Row[]>(() => {
    const omap = new Map<string, PricingOverride>()
    for (const o of overrides) omap.set(o.slug.toLowerCase(), o)
    const list: Row[] = models.map((m) => {
      const o = omap.get(m.id.toLowerCase())
      return {
        slug: m.id,
        // 展示名优先级：后台改名 > 目录回传名（/v1/models 已同步改名）> 目录中文名映射 > slug
        cn: o?.cn_name || m.cn_name || cnMap[m.id] || m.id,
        kind: m.kind,
        unit: m.billing?.unit || (m.kind === "text" ? "token" : "call"),
        defaultPrice: m.price || 0,
        override: o,
        offline: false,
      }
    })
    // 补入已下架（不在公开目录）的覆盖记录，保证能重新上架
    for (const o of overrides) {
      if (!models.some((m) => m.id.toLowerCase() === o.slug.toLowerCase())) {
        list.push({
          slug: o.slug,
          cn: o.cn_name || cnMap[o.slug] || o.slug,
          kind: o.kind || "image",
          // 下架模型不在公开目录里，优先用定价记录里存的计费单位，避免把按次模型错认成按秒
          unit: o.billing_unit || (o.kind === "text" ? "token" : o.kind === "video" ? "second" : "call"),
          defaultPrice: 0,
          override: o,
          offline: !o.enabled,
        })
      }
    }
    return list
  }, [models, overrides, cnMap])

  const offlineCount = useMemo(() => rows.filter((r) => r.offline).length, [rows])
  const visible = useMemo(() => (showOffline ? rows : rows.filter((r) => !r.offline)), [rows, showOffline])

  const filtered = useMemo(() => {
    // 归一化搜索：忽略大小写与 -_空格· 等分隔符，中文名和英文 ID 都能精确命中
    const norm = (t: string) => t.toLowerCase().replace(/[-_.\s·]/g, "")
    const kw = norm(q.trim())
    return visible.filter((r) => {
      if (topTab !== "all" && r.kind !== topTab) return false
      if (kw) {
        const hay = norm(`${r.slug} ${r.cn} ${r.override?.cn_name || ""}`)
        if (!hay.includes(kw)) return false
      }
      return true
    })
  }, [visible, topTab, q])

  const counts = useMemo(
    () => ({
      all: visible.length,
      image: visible.filter((r) => r.kind === "image").length,
      video: visible.filter((r) => r.kind === "video").length,
      text: visible.filter((r) => r.kind === "text").length,
    }),
    [visible],
  )

  function openEdit(r: Row) {
    const o = r.override
    const text = isTextRow(r)
    const perSec = r.unit === "second"
    setEdit({
      slug: r.slug,
      cn: r.cn,
      kind: r.kind,
      unit: r.unit,
      enabled: o ? !!o.enabled : true,
      sell_price:
        o && o.sell_price > 0 ? String(o.sell_price) : !text && !perSec && r.defaultPrice ? String(r.defaultPrice) : "",
      sell_per_sec: o && o.sell_per_sec > 0 ? String(o.sell_per_sec) : perSec && r.defaultPrice ? String(r.defaultPrice) : "",
      text_in:
        o && o.text_in > 0
          ? String(K2M(o.text_in))
          : text && r.defaultPrice
            ? String(K2M(r.defaultPrice))
            : "",
      text_out: o && o.text_out > 0 ? String(K2M(o.text_out)) : "",
      min_charge: o && o.min_charge > 0 ? String(o.min_charge) : "",
    })
  }

  function num(v: string): number {
    const n = Number(v)
    return isFinite(n) && n > 0 ? Math.round(n * 100000) / 100000 : 0
  }

  async function doSave() {
    if (!edit) return
    setSaving(true)
    try {
      const text = edit.kind === "text" || edit.unit === "token"
      const perSec = edit.unit === "second"
      await onSave({
        slug: edit.slug,
        kind: edit.kind,
        unit: edit.unit,
        cn_name: edit.cn,
        enabled: edit.enabled,
        pricing_mode: "fixed",
        sell_price: text ? 0 : num(edit.sell_price),
        sell_per_sec: perSec ? num(edit.sell_per_sec) : 0,
        // 输入框按「元/百万 Token」填写，落库前 ÷1000 归一回内部 元/千token 口径
        text_in: text ? M2K(edit.text_in) : 0,
        text_out: text ? M2K(edit.text_out) : 0,
        min_charge: text ? num(edit.min_charge) : 0,
      })
      setEdit(null)
    } catch (e: any) {
      toast.error(e?.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function quickToggle(r: Row) {
    const o = r.override
    const nextEnabled = o ? !o.enabled : false
    try {
      if (!nextEnabled && !o) {
        await onSave({ slug: r.slug, kind: r.kind, unit: r.unit, cn_name: r.cn, enabled: false, pricing_mode: "auto" })
      } else if (o) {
        await onSave({
          slug: r.slug,
          kind: r.kind,
          unit: r.unit,
          cn_name: r.cn,
          enabled: nextEnabled,
          pricing_mode: o.pricing_mode === "fixed" ? "fixed" : "auto",
          sell_price: o.sell_price,
          sell_per_sec: o.sell_per_sec,
          text_in: o.text_in,
          text_out: o.text_out,
          min_charge: o.min_charge,
        })
      }
    } catch (e: any) {
      toast.error(e?.message || "操作失败")
    }
  }

  function startRename(r: Row) {
    setEditSlug(r.slug)
    setEditName(r.cn)
  }
  function cancelRename() {
    setEditSlug(null)
    setEditName("")
  }
  // 行内改名只动展示名：其余字段（上下架、定价模式、价格）原样带回，绝不误改。
  async function commitRename(r: Row) {
    const name = editName.trim()
    if (!name || name === r.cn) {
      cancelRename()
      return
    }
    setNameSaving(true)
    try {
      const o = r.override
      await onSave({
        slug: r.slug,
        kind: r.kind,
        unit: r.unit,
        cn_name: name,
        enabled: o ? !!o.enabled : true,
        pricing_mode: o?.pricing_mode === "fixed" ? "fixed" : "auto",
        sell_price: o?.sell_price ?? 0,
        sell_per_sec: o?.sell_per_sec ?? 0,
        text_in: o?.text_in ?? 0,
        text_out: o?.text_out ?? 0,
        min_charge: o?.min_charge ?? 0,
      })
      cancelRename()
    } catch (e: any) {
      toast.error(e?.message || "改名失败")
    } finally {
      setNameSaving(false)
    }
  }

  async function doSyncRates() {
    try {
      const d = await onSyncRates()
      const s = d.summary || {}
      toast.success(
        `已同步 ${d.synced} 个模型的成功率（来源：${d.upstream_supported ? "上游渠道" : "本地近30天统计"}；有样本 ${s.with_data ?? 0} 个）`,
      )
    } catch (e: any) {
      toast.error(e?.message || "成功率同步失败")
    }
  }

  const isEditText = !!edit && (edit.kind === "text" || edit.unit === "token")
  const isEditPerSec = !!edit && edit.unit === "second"
  const editPerLabel = !!edit && edit.kind === "image" ? "每张售价（元/张）" : "每次售价（元/次）"

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Tag className="w-4 h-4 text-primary" /> 模型定价
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            自定义每个模型对客户的售价；不设置则按系统默认加价。下架后客户将无法调用该模型。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={doSyncRates} disabled={rateSyncing}>
            <RefreshCw className={`w-4 h-4 mr-1 ${rateSyncing ? "animate-spin" : ""}`} />
            {rateSyncing ? "同步中…" : "同步上游成功率"}
          </Button>
          <Button variant="outline" size="sm" onClick={onReload} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} />刷新
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Tabs value={topTab} onValueChange={(v) => setTopTab(v as typeof topTab)}>
          <TabsList>
            <TabsTrigger value="all">全部 {counts.all}</TabsTrigger>
            <TabsTrigger value="image">图片 {counts.image}</TabsTrigger>
            <TabsTrigger value="video">视频 {counts.video}</TabsTrigger>
            <TabsTrigger value="text">文本 {counts.text}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative flex-1 max-w-xs">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜中文名或英文名，两样都行" className="pl-9 h-9" />
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none whitespace-nowrap">
          <Switch checked={showOffline} onCheckedChange={setShowOffline} className="scale-90" />
          显示已下架（{offlineCount}）
        </label>
      </div>

      <div className="rounded-lg border border-border overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[300px]">模型</TableHead>
              <TableHead>类型</TableHead>
              <TableHead>计费</TableHead>
              <TableHead>当前售价</TableHead>
              <TableHead>成功率</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(modelsLoading || loading) && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                  加载中…
                </TableCell>
              </TableRow>
            )}
            {!modelsLoading && !loading && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                  没有匹配的模型
                </TableCell>
              </TableRow>
            )}
            {!modelsLoading &&
              !loading &&
              filtered.slice(0, 200).map((r) => (
                <TableRow key={r.slug}>
                  <TableCell>
                    {editSlug === r.slug ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          autoFocus
                          value={editName}
                          maxLength={60}
                          disabled={nameSaving}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitRename(r)
                            if (e.key === "Escape") cancelRename()
                          }}
                          className="h-8 text-sm flex-1 min-w-0"
                        />
                        <Button size="sm" className="h-8 px-2 shrink-0" onClick={() => commitRename(r)} disabled={nameSaving}>
                          {nameSaving ? "保存中" : "保存"}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 px-2 shrink-0" onClick={cancelRename} disabled={nameSaving}>
                          取消
                        </Button>
                      </div>
                    ) : (
                      <div className="group flex items-start gap-1">
                        <div className="min-w-0">
                          <div className="font-medium text-sm leading-tight">{r.cn}</div>
                          <div className="text-[11px] text-muted-foreground font-mono mt-0.5 break-all">{r.slug}</div>
                        </div>
                        <button
                          type="button"
                          title="改展示名（回车保存，ESC 取消）"
                          onClick={() => startRename(r)}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity mt-0.5 text-muted-foreground hover:text-primary shrink-0"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{kindLabel(r.kind)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{billingLabel(r)}</TableCell>
                  <TableCell className="text-sm font-semibold text-primary">{effectivePrice(r)}</TableCell>
                  <TableCell>
                    <RateBadge o={r.override} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge r={r} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => openEdit(r)}>
                        <Pencil className="w-3.5 h-3.5 mr-1" />定价
                      </Button>
                      {r.override && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-muted-foreground"
                          onClick={() => onReset(r.slug)}
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1" />默认
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className={`h-8 px-2 ${r.override && !r.override.enabled ? "text-primary" : "text-destructive"}`}
                        onClick={() => quickToggle(r)}
                      >
                        <PowerOff className="w-3.5 h-3.5 mr-1" />
                        {r.override && !r.override.enabled ? "上架" : "下架"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
      {filtered.length > 200 && (
        <p className="text-xs text-muted-foreground text-center">仅显示前 200 条，用搜索或分类筛选找到目标模型</p>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>模型定价</DialogTitle>
            <DialogDescription>
              <div className="font-medium text-foreground">{edit?.cn}</div>
              <div className="font-mono text-[11px] break-all mt-0.5">{edit?.slug}</div>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {edit && (
              <div className="space-y-1">
                <Label className="text-xs">模型展示名（客户可见，改名不影响调用标识）</Label>
                <Input
                  value={edit.cn}
                  maxLength={60}
                  onChange={(e) => setEdit({ ...edit, cn: e.target.value })}
                  placeholder="如：Seedance 2.0 漫剧特价"
                />
              </div>
            )}
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <div className="text-sm font-medium">{edit?.enabled ? "上架中" : "已下架"}</div>
                <div className="text-xs text-muted-foreground">
                  关闭后客户调用该模型会被拒绝，模型广场也不再展示
                </div>
              </div>
              <Switch checked={edit?.enabled ?? true} onCheckedChange={(v) => setEdit((s) => (s ? { ...s, enabled: v } : s))} />
            </div>

            {edit?.enabled && (
              <div className="space-y-3 rounded-lg border border-border p-3">
                {isEditText ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">输入价（元/百万 Token）</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={edit.text_in}
                          onChange={(e) => setEdit({ ...edit, text_in: e.target.value })}
                          placeholder="照上游报价直接填，如 16"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">输出价（元/百万 Token）</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={edit.text_out}
                          onChange={(e) => setEdit({ ...edit, text_out: e.target.value })}
                          placeholder="照上游报价直接填，如 15"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">单次保底（元，留空不设）</Label>
                      <Input
                        type="number"
                        step="0.001"
                        min="0"
                        value={edit.min_charge}
                        onChange={(e) => setEdit({ ...edit, min_charge: e.target.value })}
                        placeholder="如 0.01"
                      />
                    </div>
                  </>
                ) : isEditPerSec ? (
                  <>
                    <div className="space-y-1">
                      <Label className="text-xs">每秒售价（元/秒）</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={edit.sell_per_sec}
                        onChange={(e) => setEdit({ ...edit, sell_per_sec: e.target.value })}
                        placeholder="如 1.2"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">或每次固定价（元/次，留空则按秒计）</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={edit.sell_price}
                        onChange={(e) => setEdit({ ...edit, sell_price: e.target.value })}
                        placeholder="如 6"
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-xs">{editPerLabel}</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={edit.sell_price}
                      onChange={(e) => setEdit({ ...edit, sell_price: e.target.value })}
                      placeholder="如 0.8"
                    />
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground">
                  设为固定价后按此价对客户计费，不再随上游成本浮动；价格留空则保持系统默认。
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>
              取消
            </Button>
            <Button className="bg-primary text-primary-foreground" onClick={doSave} disabled={saving}>
              {saving ? "保存中…" : "保存定价"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
