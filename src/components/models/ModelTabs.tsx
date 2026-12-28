import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ModelTopTab } from "@/lib/modelCategory"
import { TOP_TABS } from "@/lib/modelCategory"

export function ModelTabs({ active, onChange, counts }: {
  active: ModelTopTab
  onChange: (v: ModelTopTab) => void
  counts?: Record<ModelTopTab, number>
}) {
  return (
    <Tabs value={active} onValueChange={(v) => onChange(v as ModelTopTab)}>
      <TabsList className="bg-muted/60 flex-wrap h-auto gap-1">
        {TOP_TABS.filter((t) => !counts || counts[t.key] > 0).map((t) => (
          <TabsTrigger key={t.key} value={t.key} className="gap-1.5">
            {t.label}
            {counts && (
              <span className="ml-0.5 rounded-full bg-background/70 px-1.5 text-[10px] leading-4 text-muted-foreground">
                {counts[t.key]}
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
