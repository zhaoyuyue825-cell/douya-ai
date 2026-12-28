import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { Boxes, Loader2, Plus, Pencil, Trash2, RefreshCw, Info } from "lucide-react"
import { toast } from "sonner"

export type CustomModel = {
  id: string
  slug: string
  cn_name: string
  channel: string
  channel_cn: string
  up_model: string
  unit: string
  res_options: string[]
  res_def: string
  ratio_options: string[]
  ratio_def: string
  dures: number[]
  prices: Record<string, number>
  max_img: number
  max_aud: number
  max_vid: number
  max_ref_total: number
  max_prompt: number
  rate_cost: number
  enabled: boolean
  note: string
  created?: string
  updated?: string
}

const CHANNELS: { value: string; label: string; prefix: string }[] = [
  { value: "omni", label: "YF 全能渠道（omni-）", prefix: "omni-" },
  { value: "lec", label: "lecapi 新视频渠道（lec-）", prefix: "lec-" },
  { value: "gv", label: "genvi 渠道（gv-）", prefix: "gv-" },
  { value: "hy", label: "HY 幻境渠道（hy-）", prefix: "hy-" },
  { value: "fc", label: "A创作渠道（fc-）", prefix: "fc-" },
  { value: "hx", label: "慧心渠道（hx-）", prefix: "hx-" },
]

type FormState = {
  id: string
  channel: string
  name: string
  cn_name: string
  up_model: string
  unit: "call" | "second"
  res_text: string
  res_def: string
  ratio_text: string
  ratio_def: string
  dures_text: string
  prices: Record<string, string>
  max_img: string
  max_aud: string
  max_vid: string
  max_ref_total: string
  max_prompt: string
  rate_cost: string
  note: string
  enabled: boolean
}

function emptyForm(): FormState {
  return {
    id: "",
    channel: "hx",
    name: "",
    cn_name: "",
    up_model: "",
    unit: "call",
    res_text: "720P",
    res_def: "720P",
    ratio_text: "16:9,9:16,1:1,4:3,3:4,21:9",
    ratio_def: "16:9",
    dures_text: "4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30",
    prices: {},
    max_img: "10",
    max_aud: "5",
    max_vid: "0",
    max_ref_total: "0",
    max_prompt: "0",
    rate_cost: "0",
    note: "",
    enabled: true,
  }
}

function modelToForm(m: CustomModel): FormState {
  const prices: Record<string, string> = {}
  for (const r of m.res_options || []) {
    const v = (m.prices || {})[r]
    if (v != null) prices[r] = String(v)
  }
  return {
    id: m.id,
    channel: m.channel,
    name: m.slug.replace(/^(omni|lec|gv|hy|fc|hx)-/, ""),
    cn_name: m.cn_name,
    up_model: m.up_model,
    unit: m.unit === "second" ? "second" : "call",
    res_text: (m.res_options || []).join(","),
    res_def: m.res_def || "",
    ratio_text: (m.ratio_options || []).join(","),
    ratio_def: m.ratio_def || "",
    dures_text: (m.dures || []).join(","),
    prices,
    max_img: String(m.max_img || 0),
    max_aud: String(m.max_aud || 0),
    max_vid: String(m.max_vid || 0),
    max_ref_total: String(m.max_ref_total || 0),
    max_prompt: String(m.max_prompt || 0),
    rate_cost: String(m.rate_cost || 0),
    note: m.note || "",
    enabled: m.enabled !== false,
  }
}

function splitCsv(s: string): string[] {
  return String(s || "")
    .split(/[,，、\/\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
}

function channelPrefix(ch: string): string {
  const hit = CHANNELS.find((c) => c.value === ch)
  return hit ? hit.prefix : ""
}

function priceSummary(m: CustomModel): string {
  const keys = Object.keys(m.prices || {})
  if (!keys.length) return "未定价（下单会被拦截）"
  const unitTxt = m.unit === "second" ? "元/秒" : "元/次"
  return keys.map((k) => `${k} ${m.prices[k]}${unitTxt}`).join(" · ")
}

export function CustomModelsTab(props: {
  items: CustomModel[]
  loading: boolean
  onReload: () => Promise<void> | void
  onSave: (payload: Record<string, unknown>) => Promise<unknown>
  onToggle: (id: string, enabled: boolean) => Promise<void> | void
  onDelete: (id: string) => Promise<void> | void
}) {
  const { items, loading, onReload, onSave, onToggle, onDelete } = props
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formErr, setFormErr] = useState("")
  const [confirmDel, setConfirmDel] = useState("")
  const [toggling, setToggling] = useState("")

  const resList = useMemo(() => splitCsv(form.res_text), [form.res_text])
  const ratioList = useMemo(() => splitCsv(form.ratio_text), [form.ratio_text])
  const slugPreview = form.name
    ? channelPrefix(form.channel) +
      form.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60)
    : ""

  function openNew() {
    setForm(emptyForm())
    setFormErr("")
    setFormOpen(true)
  }
  function openEdit(m: CustomModel) {
    setForm(modelToForm(m))
    setFormErr("")
    setFormOpen(true)
  }

  async function doSave() {
    setFormErr("")
    if (!form.name.trim()) {
      setFormErr("请填写货号短名")
      return
    }
    if (!form.cn_name.trim()) {
      setFormErr("请填写展示名称")
      return
    }
    if (!form.up_model.trim()) {
      setFormErr("请填写上游模型 ID")
      return
    }
    const prices: Record<string, number> = {}
    for (const r of resList) {
      const raw = String(form.prices[r] ?? "").trim()
      if (!raw) continue
      const n = Number(raw)
      if (isNaN(n) || n <= 0) {
        setFormErr(`分辨率 ${r} 的售价需为正数`)
        return
      }
      prices[r] = Math.round(n * 100) / 100
    }
    setSaving(true)
    try {
      await onSave({
        id: form.id || undefined,
        channel: form.channel,
        name: form.name,
        cn_name: form.cn_name,
        up_model: form.up_model,
        unit: form.unit,
        res_text: form.res_text,
        res_def: resList.includes(form.res_def) ? form.res_def : resList[0] || "",
        ratio_text: form.ratio_text,
        ratio_def: ratioList.includes(form.ratio_def) ? form.ratio_def : ratioList[0] || "",
        dures_text: form.dures_text,
        prices,
        max_img: Number(form.max_img) || 0,
        max_aud: Number(form.max_aud) || 0,
        max_vid: Number(form.max_vid) || 0,
        max_ref_total: Number(form.max_ref_total) || 0,
        max_prompt: Number(form.max_prompt) || 0,
        rate_cost: Number(form.rate_cost) || 0,
        note: form.note,
        enabled: form.enabled,
      })
      setFormOpen(false)
    } catch (e) {
      setFormErr((e as Error).message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 flex items-start gap-3 shadow-sm">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground space-y-1">
          <div className="font-medium text-foreground">在这里填调用信息，新模型即时上架——不用再等开发改代码</div>
          <div>选择渠道、填上游模型 ID 和参数、配好售价即可；会员端与焕影会自动看到新货号并按站内协议调用。</div>
          <div>售价留空则暂时拒绝下单（提示「尚未定价」），补价后自动放行；之后也可随时到「模型定价」页覆盖价格或下架。</div>
          <div>注意：仅支持现有六条视频渠道；全新渠道（新站点协议）仍需开发接入。</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">自定义模型（{items.length}）</div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => onReload()} disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          </Button>
          <Button size="sm" className="bg-primary text-primary-foreground" onClick={openNew}>
            <Plus className="w-4 h-4 mr-1" />新增模型
          </Button>
        </div>
      </div>

      {loading && items.length === 0 && (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">加载中…</div>
      )}
      {!loading && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          <Boxes className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
          还没有自定义模型——点右上角「新增模型」开始上架
        </div>
      )}

      <div className="space-y-2">
        {items.map((m) => (
          <div key={m.id} className="rounded-xl border border-border bg-card p-3 shadow-md">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm truncate">{m.cn_name}</span>
                  <Badge variant="secondary" className="text-xs">{m.channel_cn}</Badge>
                  <Badge variant={m.unit === "second" ? "outline" : "default"} className="text-xs">
                    {m.unit === "second" ? "按秒" : "按次"}
                  </Badge>
                  {m.enabled === false && <Badge variant="destructive" className="text-xs">已停用</Badge>}
                </div>
                <div className="text-xs text-muted-foreground mt-1 font-mono break-all">{m.slug} → {m.up_model}</div>
                <div className="text-xs mt-1">
                  <span className={Object.keys(m.prices || {}).length ? "text-foreground" : "text-destructive"}>{priceSummary(m)}</span>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  分辨率 {(m.res_options || []).join("/")} · 画幅 {(m.ratio_options || []).join("/")} · 时长 {m.dures && m.dures.length ? `${m.dures[0]}–${m.dures[m.dures.length - 1]}秒` : "-"} · 素材 图{m.max_img || 0}/音{m.max_aud || 0}/视频{m.max_vid || 0}
                  {m.note ? ` · ${m.note}` : ""}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <Switch
                  checked={m.enabled !== false}
                  disabled={toggling === m.id}
                  onCheckedChange={async (v) => {
                    setToggling(m.id)
                    try {
                      await onToggle(m.id, v)
                    } catch (e) {
                      toast.error((e as Error).message)
                    } finally {
                      setToggling("")
                    }
                  }}
                />
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(m)} title="编辑">
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  {confirmDel === m.id ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={async () => {
                        try {
                          await onDelete(m.id)
                          setConfirmDel("")
                        } catch (e) {
                          toast.error((e as Error).message)
                        }
                      }}
                    >
                      确认删除
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setConfirmDel(m.id)}
                      title="删除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-lg max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? "编辑自定义模型" : "新增自定义模型"}</DialogTitle>
            <DialogDescription>
              填调用信息即可上架。
              {slugPreview ? (
                <>
                  最终货号：<span className="font-mono text-foreground">{slugPreview}</span>（渠道前缀自动生成）
                </>
              ) : (
                "货号 = 渠道前缀 + 短名，自动生成"
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>渠道</Label>
                <Select value={form.channel} onValueChange={(v) => setForm((f) => ({ ...f, channel: v }))}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CHANNELS.map((ch) => (
                      <SelectItem key={ch.value} value={ch.value}>{ch.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>货号短名</Label>
                <Input placeholder="如 my-seedance" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>展示名称（会员看到的名字）</Label>
              <Input placeholder="如 Seedance 2.6 冲量版 视频" value={form.cn_name} onChange={(e) => setForm((f) => ({ ...f, cn_name: e.target.value }))} />
            </div>

            <div className="space-y-1.5">
              <Label>上游模型 ID（模型卡上的调用标识）</Label>
              <Input placeholder="如 105 或 lec-xxx" value={form.up_model} onChange={(e) => setForm((f) => ({ ...f, up_model: e.target.value }))} />
            </div>

            <div className="space-y-1.5">
              <Label>计费方式</Label>
              <div className="flex gap-4">
                <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                  <input type="radio" name="cm-unit" className="accent-primary" checked={form.unit === "call"} onChange={() => setForm((f) => ({ ...f, unit: "call" }))} />
                  按次（每条一口价）
                </label>
                <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                  <input type="radio" name="cm-unit" className="accent-primary" checked={form.unit === "second"} onChange={() => setForm((f) => ({ ...f, unit: "second" }))} />
                  按视频时长（元/秒）
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>分辨率档位（逗号分隔）</Label>
              <Input placeholder="如 480p,720p,1080p" value={form.res_text} onChange={(e) => setForm((f) => ({ ...f, res_text: e.target.value }))} />
              {resList.length > 0 && (
                <>
                  <div className="space-y-1.5 pt-1">
                    <Label>各档售价（{form.unit === "second" ? "元/秒" : "元/次"}，留空=该档未定价）</Label>
                    {resList.map((r) => (
                      <div key={r} className="flex items-center gap-2">
                        <span className="text-xs w-20 shrink-0 font-mono">{r}</span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          className="h-9"
                          placeholder={form.unit === "second" ? "如 0.5" : "如 6"}
                          value={form.prices[r] ?? ""}
                          onChange={(e) => setForm((f) => ({ ...f, prices: { ...f.prices, [r]: e.target.value } }))}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Label className="text-xs shrink-0">默认分辨率</Label>
                    <Select value={resList.includes(form.res_def) ? form.res_def : resList[0]} onValueChange={(v) => setForm((f) => ({ ...f, res_def: v }))}>
                      <SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger>
                      <SelectContent>{resList.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>可选时长（秒，逗号分隔；会员未传时按次取最大、按秒取最近档）</Label>
              <Input placeholder="如 5,10,15 或 4,5,…,30" value={form.dures_text} onChange={(e) => setForm((f) => ({ ...f, dures_text: e.target.value }))} />
            </div>

            <div className="space-y-1.5">
              <Label>画幅档位（逗号分隔）</Label>
              <Input placeholder="如 16:9,9:16,1:1" value={form.ratio_text} onChange={(e) => setForm((f) => ({ ...f, ratio_text: e.target.value }))} />
              {ratioList.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  <Label className="text-xs shrink-0">默认画幅</Label>
                  <Select value={ratioList.includes(form.ratio_def) ? form.ratio_def : ratioList[0]} onValueChange={(v) => setForm((f) => ({ ...f, ratio_def: v }))}>
                    <SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>{ratioList.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">最多参考图（0=不支持）</Label>
                <Input type="number" min="0" className="h-9" value={form.max_img} onChange={(e) => setForm((f) => ({ ...f, max_img: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">最多参考音频（0=不支持）</Label>
                <Input type="number" min="0" className="h-9" value={form.max_aud} onChange={(e) => setForm((f) => ({ ...f, max_aud: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">最多参考视频（0=不支持）</Label>
                <Input type="number" min="0" className="h-9" value={form.max_vid} onChange={(e) => setForm((f) => ({ ...f, max_vid: e.target.value }))} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">素材合计上限（0=不限）</Label>
                <Input type="number" min="0" className="h-9" value={form.max_ref_total} onChange={(e) => setForm((f) => ({ ...f, max_ref_total: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">提示词字数上限（0=不限）</Label>
                <Input type="number" min="0" className="h-9" value={form.max_prompt} onChange={(e) => setForm((f) => ({ ...f, max_prompt: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">上游成本（记账用，可 0）</Label>
                <Input type="number" step="0.001" min="0" className="h-9" value={form.rate_cost} onChange={(e) => setForm((f) => ({ ...f, rate_cost: e.target.value }))} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">备注（选填）</Label>
              <Input placeholder="如：模型卡来源、积分换算说明" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5">
              <div>
                <div className="text-sm font-medium">立即上架</div>
                <div className="text-xs text-muted-foreground">停用后会员看不到也无法下单</div>
              </div>
              <Switch checked={form.enabled} onCheckedChange={(v) => setForm((f) => ({ ...f, enabled: v }))} />
            </div>

            {formErr && (
              <div className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2 border border-destructive/30">{formErr}</div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>取消</Button>
            <Button className="bg-primary text-primary-foreground" onClick={doSave} disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
              {form.id ? "保存修改" : "上架模型"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}