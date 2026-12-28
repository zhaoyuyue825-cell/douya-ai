import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Copy } from "lucide-react"
import { toast } from "sonner"

export function ApiBaseUrlDialog({ open, onOpenChange, baseUrl }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  baseUrl: string
}) {
  const curl = `curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"grok-image-text-to-image-channel-low-price","prompt":"a cat"}'`
  function copy(s: string, label: string) {
    navigator.clipboard.writeText(s).then(
      () => toast.success(label + "已复制"),
      () => toast.error("复制失败")
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[calc(100%-2rem)]">
        <DialogHeader>
          <DialogTitle>API 地址</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <div className="text-sm font-medium mb-1.5">Base URL</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded-md bg-muted px-3 py-2 font-mono text-sm break-all">{baseUrl}</code>
              <Button size="sm" variant="outline" onClick={() => copy(baseUrl, "Base URL ")}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div>
            <div className="text-sm font-medium mb-1.5">curl 示例</div>
            <pre className="rounded-md bg-foreground text-background p-4 text-xs overflow-x-auto whitespace-pre-wrap break-all">{curl}</pre>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => copy(curl, "curl 示例 ")}>
              <Copy className="h-4 w-4 mr-1" />复制示例
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
