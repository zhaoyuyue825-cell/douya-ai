import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { KeyRound } from "lucide-react"
import { TokenRow } from "./TokenRow"
import type { ApiKeyItem } from "@/lib/api"

export function TokensTable({ keys, selected, toggleSelect, toggleSelectAll, onEdit, onRenew, onToggleStatus, onDelete, loading }: {
  keys: ApiKeyItem[]
  selected: Set<string>
  toggleSelect: (id: string) => void
  toggleSelectAll: () => void
  onEdit: (k: ApiKeyItem) => void
  onRenew: (k: ApiKeyItem) => void
  onToggleStatus: (k: ApiKeyItem) => void
  onDelete: (k: ApiKeyItem) => void
  loading: boolean
}) {
  const allSelected = keys.length > 0 && selected.size === keys.length
  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="w-10">
              <Checkbox checked={allSelected} onCheckedChange={toggleSelectAll} />
            </TableHead>
            <TableHead>名称</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>消费上限</TableHead>
            <TableHead className="hidden sm:table-cell">分组</TableHead>
            <TableHead>密钥</TableHead>
            <TableHead className="hidden md:table-cell">IP 限制</TableHead>
            <TableHead className="hidden lg:table-cell">创建时间</TableHead>
            <TableHead className="hidden lg:table-cell">最后使用</TableHead>
            <TableHead className="w-12"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={10} className="h-32 text-center text-muted-foreground">加载中…</TableCell>
            </TableRow>
          ) : keys.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="h-64 text-center">
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <KeyRound className="h-10 w-10 text-muted-foreground/40" />
                  <div>还没有令牌, 点「添加令牌」创建你的第一个 API 密钥</div>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            keys.map((item) => (
              <TokenRow key={item.id} item={item} selected={selected.has(item.id)} onToggle={toggleSelect} onEdit={onEdit} onRenew={onRenew} onToggleStatus={onToggleStatus} onDelete={onDelete} />
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}