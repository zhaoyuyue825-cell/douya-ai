import { Button } from "@/components/ui/button"
import { Copy, Check } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(code).then(
      () => { setCopied(true); toast.success("代码已复制"); setTimeout(() => setCopied(false), 1500) },
      () => toast.error("复制失败"),
    )
  }
  return (
    <div className="relative group rounded-lg border border-border overflow-hidden my-3">
      <div className="flex items-center justify-between bg-muted/50 px-3 py-1.5 border-b border-border">
        <span className="text-xs text-muted-foreground font-mono">{lang || "bash"}</span>
        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={copy}>
          {copied ? <Check className="h-3 w-3 mr-1 text-primary" /> : <Copy className="h-3 w-3 mr-1" />}
          {copied ? "已复制" : "复制"}
        </Button>
      </div>
      <pre className="bg-foreground text-background p-4 text-xs overflow-x-auto leading-relaxed">
        <code className="font-mono whitespace-pre">{code}</code>
      </pre>
    </div>
  )
}
