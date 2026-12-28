import { Plus, Link2, Trash2, Search, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function TokensToolbar(p: {
  search: string
  setSearch: (v: string) => void
  selectedCount: number
  onAdd: () => void
  onBaseUrl: () => void
  onDeleteSelected: () => void
}) {
  return (
    <div className="rounded-xl bg-card shadow-sm border border-border p-4 mb-4 flex flex-wrap items-center gap-3">
      <Button className="bg-primary hover:bg-primary/90 text-primary-foreground" onClick={p.onAdd}>
        <Plus className="h-4 w-4 mr-1" />添加令牌
      </Button>
      <Button variant="outline" onClick={p.onBaseUrl}>
        <Link2 className="h-4 w-4 mr-1" />查看 API 地址
      </Button>
      <Button
        variant="outline"
        className="text-destructive hover:text-destructive border-destructive/30 hover:bg-destructive/10"
        disabled={!p.selectedCount}
        onClick={p.onDeleteSelected}
      >
        <Trash2 className="h-4 w-4 mr-1" />删除所选 {p.selectedCount ? `(${p.selectedCount})` : ""}
      </Button>
      <div className="flex-1" />
      <div className="flex items-center gap-2">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={p.search}
            onChange={(e) => p.setSearch(e.target.value)}
            placeholder="按名称/密钥搜索"
            className="pl-8 w-64"
          />
        </div>
        <Button variant="ghost" size="icon" onClick={() => p.setSearch("")} title="重置">
          <RotateCcw className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
