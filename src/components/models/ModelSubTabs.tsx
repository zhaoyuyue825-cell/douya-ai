import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ImageSub, VideoSub } from "@/lib/modelCategory"
import { IMAGE_SUBS, VIDEO_SUBS } from "@/lib/modelCategory"

export type ImageSubValue = ImageSub | "all"
export type VideoSubValue = VideoSub | "all"

const subTabClass =
  "rounded-full px-3 py-1 h-7 text-xs data-[state=active]:bg-primary/15 data-[state=active]:text-primary data-[state=active]:shadow-none"

export function ImageSubTabs({ active, onChange }: { active: ImageSubValue; onChange: (v: ImageSubValue) => void }) {
  return (
    <Tabs value={active} onValueChange={(v) => onChange(v as ImageSubValue)}>
      <TabsList className="bg-muted/40 p-1 gap-1 h-auto">
        <TabsTrigger value="all" className={subTabClass}>全部</TabsTrigger>
        {IMAGE_SUBS.map((s) => (
          <TabsTrigger key={s.key} value={s.key} className={subTabClass}>{s.label}</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

export function VideoSubTabs({ active, onChange }: { active: VideoSubValue; onChange: (v: VideoSubValue) => void }) {
  return (
    <Tabs value={active} onValueChange={(v) => onChange(v as VideoSubValue)}>
      <TabsList className="bg-muted/40 p-1 gap-1 h-auto">
        <TabsTrigger value="all" className={subTabClass}>全部</TabsTrigger>
        {VIDEO_SUBS.map((s) => (
          <TabsTrigger key={s.key} value={s.key} className={subTabClass}>{s.label}</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
