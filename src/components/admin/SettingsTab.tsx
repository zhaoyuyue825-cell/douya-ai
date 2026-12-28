import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { RefreshCw, Save, Settings2, Eye, EyeOff, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import type { ChannelStatus } from "@/pages/Admin/useAdmin"

function fmtWan(n: number): string {
  return n >= 10000 ? `${(n / 10000).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} 万` : String(n)
}

function ChannelStatusCard({
  status,
  loading,
  onReload,
}: {
  status: ChannelStatus | null | undefined
  loading: boolean
  onReload: () => void
}) {
  const tone = useMemo(() => {
    if (!status) return "muted" as const
    if (!status.configured) return "warn" as const
    if (!status.alive) return "err" as const
    const exp = status.expires_at ? new Date(status.expires_at).getTime() : null
    const days = exp === null ? null : Math.floor((exp - Date.now()) / 86400000)
    if (!status.is_active || (days !== null && days < 0)) return "err" as const
    if (days !== null && days <= 7) return "warn" as const
    return "ok" as const
  }, [status])

  const days = useMemo(() => {
    if (!status?.expires_at) return null
    const exp = new Date(status.expires_at).getTime()
    return Number.isNaN(exp) ? null : Math.floor((exp - Date.now()) / 86400000)
  }, [status])

  const toneCls =
    tone === "err"
      ? "border-destructive/40 bg-destructive/5"
      : tone === "warn"
        ? "border-primary/40 bg-primary/5"
        : tone === "ok"
          ? "border-border bg-card"
          : "border-border bg-card"

  return (
    <div className={`rounded-xl border px-4 py-3 shadow-sm ${toneCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-foreground">生图渠道状态</span>
          {!status && <Badge variant="secondary" className="text-[11px]">{loading ? "查询中…" : "未查询"}</Badge>}
          {status && !status.configured && (
            <Badge variant="outline" className="text-[11px] text-destructive border-destructive/40">未配置密钥</Badge>
          )}
          {status && status.alive && (
            <Badge
              variant="outline"
              className={`text-[11px] ${tone === "err" ? "text-destructive border-destructive/40" : "text-primary border-primary/40"}`}
            >
              {status.is_active ? "订阅生效中" : "订阅已失效"}
            </Badge>
          )}
          {status && status.alive && days !== null && (
            <Badge variant="secondary" className="text-[11px]">
              {days < 0 ? "已到期" : `剩 ${days} 天到期`}
            </Badge>
          )}
        </div>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onReload} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
          刷新状态
        </Button>
      </div>
      {status?.alive ? (
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
          {status.remaining !== undefined && status.remaining !== null && (
            <span>
              剩余额度 <span className="font-mono text-foreground">{status.remaining.toFixed(2)} {status.unit || "USD"}</span>
            </span>
          )}
          {status.weekly_used !== undefined && status.weekly_used !== null && status.weekly_limit ? (
            <span>
              周窗口已用{" "}
              <span className="font-mono text-foreground">
                {fmtWan(status.weekly_used)} / {fmtWan(status.weekly_limit)}（{(status.weekly_used / status.weekly_limit * 100).toFixed(1)}%）
              </span>
            </span>
          ) : null}
          {status.expires_at && (
            <span>
              到期 <span className="font-mono text-foreground">{status.expires_at.slice(0, 10)}</span>
            </span>
          )}
          {status.plan_name && <span>套餐 {status.plan_name}</span>}
        </div>
      ) : status ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {status.configured ? `查询失败：${status.error || "渠道暂不可达"}` : "尚未配置渠道密钥，配置后可在此查看额度与到期提醒。"}
        </p>
      ) : null}
    </div>
  )
}

// 文本渠道（1a2 聚合）状态卡：2026-11-25 站长补令——1a2 平台模型保留，dsx-v41-flash 已恢复进
// 网站模型目录在售；其余文本货号仅对已接入客户端（如啄木鸟）开放。与生图渠道分属不同令牌/分组，各自独立探活。
function TextChannelCard({ status, loading }: { status?: ChannelStatus | null; loading: boolean }) {
  const st = status?.text
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-foreground">文本渠道状态</span>
        {!st && <Badge variant="secondary" className="text-[11px]">{loading ? "查询中…" : "未查询"}</Badge>}
        {st && !st.configured && (
          <Badge variant="outline" className="text-[11px] text-destructive border-destructive/40">未配置密钥</Badge>
        )}
        {st && st.alive && (
          <Badge variant="outline" className="text-[11px] text-primary border-primary/40">密钥可用</Badge>
        )}
      </div>
      {st?.alive ? (
        <div className="mt-2 text-xs text-muted-foreground">
          密钥可用，已授权 <span className="font-mono text-foreground">{st.models_total ?? "若干"}</span> 个上游模型；
          文本通道密钥可用；文本货号 dsx-v41-flash 已在网站模型目录在售，其余文本货号仅供已接入客户端（如啄木鸟）调用。
        </div>
      ) : st ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {st.configured
            ? `查询失败：${st.error || "渠道暂不可达"}`
            : "尚未配置「1a2 文本渠道密钥」；已接入客户端（如啄木鸟）的文本调用依赖此密钥，请先填写，再点上方「刷新状态」。"}
        </p>
      ) : null}
    </div>
  )
}

// 视频渠道状态卡（NovaAPI 同族协议）：站点共享密钥，会员免绑、有余额即可下单。
// 在售：lec = lecapi 站点、genvi = Genvi 站点、hy = HY 幻境站点（2026年12月补齐后两张卡）；lg- 系列已下架。
function VideoChannelCard({
  status,
  loading,
  title,
  okNote,
  keyLabel,
}: {
  status?: ChannelStatus | null
  loading: boolean
  title: string
  okNote: string
  keyLabel: string
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-foreground">{title}</span>
        {!status && <Badge variant="secondary" className="text-[11px]">{loading ? "查询中…" : "未查询"}</Badge>}
        {status && !status.configured && (
          <Badge variant="outline" className="text-[11px] text-destructive border-destructive/40">未配置密钥</Badge>
        )}
        {status && status.alive && (
          <Badge variant="outline" className="text-[11px] text-primary border-primary/40">密钥可用</Badge>
        )}
      </div>
      {status?.alive ? (
        <div className="mt-2 space-y-1">
          <div className="text-xs text-muted-foreground">{okNote}</div>
          {status.remaining != null && (
            <div className={`text-xs ${status.remaining <= 0 ? "text-destructive" : "text-muted-foreground"}`}>
              {status.remaining <= 0
                ? "该站点账户积分为 0——请先去上游站内充值，否则下单会被拒单并自动退款。"
                : `该站点账户余额：${status.remaining}${status.mode === "fc" ? " 积分" : status.mode === "omni" ? " 美元" : " 点"}（不足时下单会被上游拒单并自动退款）`}
            </div>
          )}
        </div>
      ) : status ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {status.configured
            ? `查询失败：${status.error || "渠道暂不可达"}`
            : `尚未配置「${keyLabel}」；使用该渠道货号前请先填写，再点上方「刷新状态」。`}
        </p>
      ) : null}
    </div>
  )
}

export type AdminSettingItem = {
  key: string
  label: string
  description: string
  group: string
  secret: boolean
  kind: "text" | "bool" | string
  placeholder?: string
  source: "db" | "env" | "default" | string
  has_value: boolean
  value: string
  preview?: string
  default_value?: string
}

const SOURCE_LABEL: Record<string, string> = {
  db: "后台已保存",
  env: "进程默认",
  default: "内置默认",
}

export function SettingsTab({
  items,
  loading,
  onReload,
  onSave,
  channelStatus,
  channelLoading,
  onReloadChannel,
}: {
  items: AdminSettingItem[]
  loading: boolean
  onReload: () => void
  onSave: (payload: { values: Record<string, string>; clear: string[] }) => Promise<unknown>
  channelStatus?: ChannelStatus | null
  channelLoading?: boolean
  onReloadChannel?: () => void
}) {
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [showSecret, setShowSecret] = useState<Record<string, boolean>>({})
  const [clearKeys, setClearKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const next: Record<string, string> = {}
    for (const it of items) {
      if (it.secret) next[it.key] = ""
      else next[it.key] = it.value ?? ""
    }
    setDraft(next)
    setClearKeys(new Set())
    setShowSecret({})
  }, [items])

  const groups = useMemo(() => {
    const map = new Map<string, AdminSettingItem[]>()
    for (const it of items) {
      const g = it.group || "其他"
      if (!map.has(g)) map.set(g, [])
      map.get(g)!.push(it)
    }
    return Array.from(map.entries())
  }, [items])

  const dirty = useMemo(() => {
    if (clearKeys.size > 0) return true
    for (const it of items) {
      const d = draft[it.key]
      if (it.secret) {
        if (d && d.length > 0) return true
      } else if (String(d ?? "") !== String(it.value ?? "")) {
        return true
      }
    }
    return false
  }, [items, draft, clearKeys])

  function setValue(key: string, value: string) {
    setDraft((prev) => ({ ...prev, [key]: value }))
    setClearKeys((prev) => {
      if (!prev.has(key)) return prev
      const n = new Set(prev)
      n.delete(key)
      return n
    })
  }

  function markClear(key: string) {
    setClearKeys((prev) => {
      const n = new Set(prev)
      n.add(key)
      return n
    })
    setDraft((prev) => ({ ...prev, [key]: "" }))
  }

  async function handleSave() {
    const values: Record<string, string> = {}
    for (const it of items) {
      if (clearKeys.has(it.key)) continue
      const d = draft[it.key] ?? ""
      if (it.secret) {
        if (d.trim()) values[it.key] = d.trim()
      } else if (String(d) !== String(it.value ?? "")) {
        values[it.key] = String(d)
      }
    }
    const clear = Array.from(clearKeys)
    if (!Object.keys(values).length && !clear.length) {
      toast.message("没有需要保存的修改")
      return
    }
    setSaving(true)
    try {
      await onSave({ values, clear })
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-primary" />
            系统设置
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            在这里改后台密码、上游密钥、分配规则等。密钥类只显示预览，重新输入才会覆盖。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onReload} disabled={loading || saving}>
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
            刷新
          </Button>
          <Button
            size="sm"
            className="bg-primary text-primary-foreground"
            onClick={handleSave}
            disabled={!dirty || saving || loading}
          >
            <Save className="h-4 w-4 mr-1" />
            {saving ? "保存中…" : "保存修改"}
          </Button>
        </div>
      </div>

      {onReloadChannel && (
        <div className="space-y-2">
          <ChannelStatusCard status={channelStatus} loading={!!channelLoading} onReload={onReloadChannel} />
          <TextChannelCard status={channelStatus} loading={!!channelLoading} />
          {/* 2026-11-25：lg- 系列全部下架后林哥站点密钥仅剩历史任务查询用途，渠道状态卡随之移除；
              omni- 系列走 YF 平台（密钥即上方生图渠道密钥），状态由上方卡片统一展示。 */}
          <VideoChannelCard
            status={channelStatus?.lec}
            loading={!!channelLoading}
            title="lecapi 视频渠道状态"
            okNote="密钥可用；lec- 系列共 6 款（Vidu Q4 / Seedance 2.0 快速 / MiniMax H3 特惠 / Seedance 2.5 FLXD 与 301010 / 万相 3.0）无需会员绑定密钥即可下单。"
            keyLabel="新视频渠道密钥"
          />
          <VideoChannelCard
            status={channelStatus?.genvi}
            loading={!!channelLoading}
            title="Genvi 视频渠道状态"
            okNote="密钥可用；gv- 系列货号无需会员绑定密钥即可下单。"
            keyLabel="Genvi 视频渠道密钥"
          />
          <VideoChannelCard
            status={channelStatus?.hy}
            loading={!!channelLoading}
            title="HY 幻境视频渠道状态"
            okNote="密钥可用；hy- 系列 HappyWan 三款（480p / 720p 超分 / 原生720p）无需会员绑定密钥即可下单。"
            keyLabel="HY 幻境视频渠道密钥"
          />
          <VideoChannelCard
            status={channelStatus?.fc}
            loading={!!channelLoading}
            title="A创作视频渠道状态"
            okNote="密钥可用（内置公用钥匙）；fc- 系列 HappyWan 两款（480p / 720p 按次）无需会员绑定密钥即可下单。"
            keyLabel="A创作视频渠道密钥"
          />
          <VideoChannelCard
            status={channelStatus?.hx}
            loading={!!channelLoading}
            title="慧心视频渠道状态"
            okNote="密钥可用（内置公用钥匙）；hx- 系列 Seedance 2.6 冲量版无需会员绑定密钥即可下单（售价需在「模型定价」设置后生效）。"
            keyLabel="慧心视频渠道密钥"
          />
          {/* 2026-12-18：YF 全能渠道由「会员绑钥制」改为全站共用钥匙（站长指定），补状态卡。
              YF 不公开余额接口，卡上不显示余额行；钥匙被平台停用时这里会红字报错。 */}
          <VideoChannelCard
            status={channelStatus?.omni}
            loading={!!channelLoading}
            title="YF 全能渠道状态"
            okNote="密钥可用（内置公用钥匙）；omni- 系列生图/视频货号与阿里云视频超分无需会员绑定密钥即可下单（2026-12-18 起全站共用）。"
            keyLabel="YF 全能渠道密钥"
          />
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          加载设置中…
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(([group, list]) => (
            <section key={group} className="rounded-xl border border-border/70 bg-card overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-border/60 bg-muted/30">
                <div className="text-sm font-semibold text-foreground">{group}</div>
              </div>
              <div className="divide-y divide-border/60">
                {list.map((it) => {
                  const isBool = it.kind === "bool"
                  const cleared = clearKeys.has(it.key)
                  const secretVisible = !!showSecret[it.key]
                  return (
                    <div key={it.key} className="p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-medium text-sm text-foreground">{it.label}</div>
                            <Badge variant="secondary" className="text-[11px]">
                              {SOURCE_LABEL[it.source] || it.source}
                            </Badge>
                            {it.secret && it.has_value && !cleared && (
                              <Badge className="bg-primary/15 text-primary border-0 text-[11px]">
                                已配置 {it.preview || ""}
                              </Badge>
                            )}
                            {cleared && (
                              <Badge variant="outline" className="text-[11px] text-destructive border-destructive/40">
                                将恢复默认
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{it.description}</p>
                        </div>
                      </div>

                      {isBool ? (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2.5">
                          <Label htmlFor={`set-${it.key}`} className="text-sm text-foreground">
                            {draft[it.key] === "1" ? "已开启" : "已关闭"}
                          </Label>
                          <Switch
                            id={`set-${it.key}`}
                            checked={draft[it.key] === "1"}
                            onCheckedChange={(v) => setValue(it.key, v ? "1" : "0")}
                          />
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="relative">
                            <Input
                              type={it.secret && !secretVisible ? "password" : "text"}
                              value={draft[it.key] ?? ""}
                              placeholder={
                                it.secret
                                  ? it.has_value && !cleared
                                    ? "已配置，留空表示不修改"
                                    : it.placeholder || "请输入"
                                  : it.placeholder || ""
                              }
                              onChange={(e) => setValue(it.key, e.target.value)}
                              className="pr-20 font-mono text-xs sm:text-sm"
                              autoComplete="off"
                            />
                            {it.secret && (
                              <button
                                type="button"
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
                                onClick={() =>
                                  setShowSecret((prev) => ({ ...prev, [it.key]: !prev[it.key] }))
                                }
                              >
                                {secretVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            )}
                          </div>
                          {it.source === "db" && (
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs text-muted-foreground"
                                onClick={() => markClear(it.key)}
                              >
                                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                恢复默认 / 进程值
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
