import { useState } from "react"
import { Copy, Eye, EyeOff, MoreVertical, Pencil, Power, RefreshCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { toast } from "sonner"
import type { ApiKeyItem } from "@/lib/api"

function maskKey(prefix: string) {
  // prefix 形如 sk-abcd...wxyz, 直接用
  return prefix
}

export function TokenRow({ item, selected, onToggle, onEdit, onRenew, onToggleStatus, onDelete }: {
  item: ApiKeyItem
  selected: boolean
  onToggle: (id: string) => void
  onEdit: (k: ApiKeyItem) => void
  onRenew: (k: ApiKeyItem) => void
  onToggleStatus: (k: ApiKeyItem) => void
  onDelete: (k: ApiKeyItem) => void
}) {
  const [revealed, setRevealed] = useState(false)
  const capRemaining = item.total_quota > 0 ? Math.max(0, item.total_quota - (item.used_quota || 0)) : null
  const groupLabel =
    item.group === "all" ? "全部模型" :
    item.group === "image" ? "仅生图" :
    item.group === "video" ? "仅生视频" : "自定义"
  const discountT = (item.group_discount && item.group_discount !== 1) ? `${item.group_discount}x` : null

  function copy() {
    navigator.clipboard.writeText(maskKey(item.key_prefix)).then(
      () => toast.success("密钥前缀已复制"),
      () => toast.error("复制失败")
    )
  }
  function tryReveal() {
    if (!revealed) {
      toast("出于安全, 已存在密钥无法再次查看完整值", { description: "如需新密钥, 请用轮换或重新创建。" })
    }
    setRevealed((v) => !v)
  }

  return (
    <tr className="border-b border-border hover:bg-muted/40 transition-colors">
      <td className="p-3">
        <Checkbox checked={selected} onCheckedChange={() => onToggle(item.id)} />
      </td>
      <td className="p-3 font-medium text-foreground">{item.display_name}</td>
      <td className="p-3">
        {item.status === "enabled" ? (
          <Badge className="bg-primary/15 text-primary border-0">已启用</Badge>
        ) : (
          <Badge variant="secondary" className="bg-muted text-muted-foreground">已禁用</Badge>
        )}
      </td>
      <td className="p-3 text-sm">
        {item.total_quota > 0 ? (
          <span>
            <span className="text-foreground font-medium" title="该密钥剩余可用消费上限">¥{capRemaining?.toFixed(2)}</span>
            <span className="text-muted-foreground"> / ¥{item.total_quota.toFixed(2)}</span>
            <div className="text-[10px] text-muted-foreground">已用 ¥{(item.used_quota || 0).toFixed(2)}</div>
          </span>
        ) : (
          <span className="text-muted-foreground">跟随钱包余额</span>
        )}
      </td>
      <td className="p-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge variant="outline" className="font-normal">{groupLabel}</Badge>
          {discountT && <Badge className="bg-primary/15 text-primary border-0 text-[10px]">{discountT}</Badge>}
        </div>
      </td>
      <td className="p-3">
        <div className="flex items-center gap-1 font-mono text-xs">
          <span className="text-foreground">{revealed ? maskKey(item.key_prefix) : maskKey(item.key_prefix)}</span>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={tryReveal} title="查看">
            {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={copy} title="复制">
            <Copy className="h-3.5 w-3.5" />
          </Button>
        </div>
      </td>
      <td className="p-3 text-xs text-muted-foreground">
        {item.ip_whitelist ? "已限制 IP" : "无限制"}
      </td>
      <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
        {new Date(item.created).toLocaleString("zh-CN", { hour12: false })}
      </td>
      <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
        {item.last_used_at ? new Date(item.last_used_at).toLocaleString("zh-CN", { hour12: false }) : "—"}
      </td>
      <td className="p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(item)}>
              <Pencil className="h-4 w-4 mr-2" />编辑
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onRenew(item)}>
              <RefreshCw className="h-4 w-4 mr-2" />调上限
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onToggleStatus(item)}>
              <Power className="h-4 w-4 mr-2" />{item.status === "enabled" ? "禁用" : "启用"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onDelete(item)}>
              <Trash2 className="h-4 w-4 mr-2" />删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  )
}
