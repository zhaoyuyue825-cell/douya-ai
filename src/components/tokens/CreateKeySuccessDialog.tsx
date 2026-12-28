import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Copy, AlertTriangle } from "lucide-react"
import { toast } from "sonner"

export function CreateKeySuccessDialog({ open, apiKey, hint, onClose }: {
  open: boolean
  apiKey: string
  hint?: string
  onClose: () => void
}) {
  function copy() {
    navigator.clipboard.writeText(apiKey).then(
      () => toast.success("密钥已复制到剪贴板"),
      () => toast.error("复制失败")
    )
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-primary" />
            请立即保存你的 API 密钥
          </DialogTitle>
          <DialogDescription>
            这条密钥只显示这一次, 关闭后无法再次查看完整值, 请立刻复制到安全的地方。
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-primary/40 bg-primary/5 p-4">
          <div className="font-mono text-sm break-all text-foreground select-all">{apiKey}</div>
        </div>
        {hint && (
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            💡 {hint}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={copy}>
            <Copy className="h-4 w-4 mr-1" />复制
          </Button>
          <Button className="bg-primary hover:bg-primary/90 text-primary-foreground" onClick={onClose}>
            我已保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
