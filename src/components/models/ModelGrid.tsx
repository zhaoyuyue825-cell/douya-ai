import { useState } from "react"
import { ModelCard } from "./ModelCard"
import { ModelDetailDialog } from "./ModelDetailDialog"
import type { ModelInfo } from "@/lib/api"
import { resolveSubKind, subKindLabel, type ModelTopTab, type ModelSubKind } from "@/lib/modelCategory"

function sortByPrice(models: ModelInfo[]) {
  return [...models].sort((a, b) => (a.price || 0) - (b.price || 0))
}

function groupBySub(models: ModelInfo[]) {
  const order = ["text2img", "img2img", "image-any", "text2video", "image2video", "video-multimodal"]
  const map = new Map<string, ModelInfo[]>()
  for (const m of models) {
    const sub = resolveSubKind(m)
    if (!map.has(sub)) map.set(sub, [])
    map.get(sub)!.push(m)
  }
  const keys = (Array.from(map.keys()) as ModelSubKind[]).sort((a, b) => order.indexOf(a) - order.indexOf(b))
  return keys.map((k) => ({ sub: k, label: subKindLabel(k), items: sortByPrice(map.get(k)!) }))
}

export function ModelGrid({ models, cn, price, onCopy, loading, topTab }: {
  models: ModelInfo[]
  cn: Record<string, string>
  price: Record<string, { base: number; sell: number; kind: ModelInfo["kind"] }>
  onCopy: (slug: string, label: string) => void
  loading: boolean
  topTab: ModelTopTab
}) {
  const [selected, setSelected] = useState<{ model: ModelInfo; cnName: string; sell: number } | null>(null)

  const handleSelect = (model: ModelInfo, cnName: string, sell: number) => {
    setSelected({ model, cnName, sell })
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-36 rounded-xl bg-muted/60 animate-pulse" />
        ))}
      </div>
    )
  }
  if (models.length === 0) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">该分类下暂无模型</div>
    )
  }

  const renderCard = (m: ModelInfo) => {
    const p = price[m.id] || { base: 0, sell: m.price, kind: m.kind }
    return (
      <ModelCard
        key={m.id}
        model={m}
        cnName={cn[m.id] || m.cn_name || m.id}
        sell={p.sell}
        tier={null}
        onCopy={onCopy}
        onSelect={handleSelect}
      />
    )
  }

  let content: React.ReactNode
  if (topTab === "text") {
    const sorted = sortByPrice(models)
    content = (
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
        {sorted.map(renderCard)}
      </div>
    )
  } else if (topTab === "all") {
    const text = sortByPrice(models.filter((m) => m.kind === "text"))
    const image = sortByPrice(models.filter((m) => m.kind === "image"))
    const video = sortByPrice(models.filter((m) => m.kind === "video"))
    const blocks: { title: string; list: ModelInfo[] }[] = []
    if (text.length) blocks.push({ title: "语言模型", list: text })
    if (image.length) blocks.push({ title: "生图模型", list: image })
    if (video.length) blocks.push({ title: "视频模型", list: video })
    content = (
      <div className="space-y-8">
        {blocks.map((b) => (
          <section key={b.title}>
            <div className="mb-3 flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-primary" />
              <h3 className="text-sm font-semibold text-foreground">{b.title}</h3>
              <span className="text-xs text-muted-foreground">{b.list.length} 个</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
              {b.list.map(renderCard)}
            </div>
          </section>
        ))}
      </div>
    )
  } else {
    const groups = groupBySub(models)
    content = (
      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.sub}>
            <div className="mb-3 flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-primary" />
              <h3 className="text-sm font-semibold text-foreground">{g.label}</h3>
              <span className="text-xs text-muted-foreground">{g.items.length} 个</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
              {g.items.map(renderCard)}
            </div>
          </section>
        ))}
      </div>
    )
  }

  return (
    <>
      {content}
      <ModelDetailDialog
        model={selected?.model || null}
        cnName={selected?.cnName || ""}
        sell={selected?.sell || 0}
        open={!!selected}
        onOpenChange={(v) => { if (!v) setSelected(null) }}
        onCopy={onCopy}
      />
    </>
  )
}
