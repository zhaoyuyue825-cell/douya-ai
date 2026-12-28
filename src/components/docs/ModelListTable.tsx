import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Copy, Check } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import type { ModelInfo } from "@/lib/api"

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-6 w-6 p-0 text-muted-foreground hover:text-primary"
      onClick={() => {
        navigator.clipboard.writeText(text)
        setCopied(true)
        toast.success("模型 ID 已复制")
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      {copied ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
    </Button>
  )
}

export function ModelListTable({ models }: { models: ModelInfo[] }) {
  return (
    <div className="rounded-lg border border-border overflow-hidden overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableHead className="text-xs">模型 ID</TableHead>
            <TableHead className="text-xs">中文名</TableHead>
            <TableHead className="text-xs">类型</TableHead>
            <TableHead className="text-xs text-right">本站单价</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {models.map((m) => {
            const isVideo = m.kind === "video"
            const u = m.billing?.unit
            const isTts = u === "character"
            const unitText = isTts ? "千字符" : u === "second" ? "秒" : u === "token" ? "百万 Token" : isVideo ? "次" : "张"
            // 语言模型对外口径统一「元/百万 Token」：接口 price 为元/千token，展示 ×1000
            const disp = u === "token" ? m.price * 1000 : m.price
            const dispText = disp >= 1 ? disp.toFixed(2) : disp.toFixed(4)
            const dispOut = u === "token" && Number(m.out_price) > 0 ? (m.out_price as number) * 1000 : 0
            const dispOutText = dispOut >= 1 ? dispOut.toFixed(2) : dispOut.toFixed(4)
            return (
            <TableRow key={m.id} className="hover:bg-muted/20">
              <TableCell>
                <div className="flex items-center gap-1">
                  <code className="text-xs font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded">{m.id}</code>
                  <CopyBtn text={m.id} />
                </div>
              </TableCell>
              <TableCell className="text-sm text-foreground">{m.cn_name}</TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {isVideo ? "视频" : m.kind === "text" ? "语言" : "图片"}
              </TableCell>
              <TableCell className="text-sm text-right tabular-nums font-semibold text-primary">
                <>
                  {dispOut > 0 ? <span className="text-[10px] font-normal text-muted-foreground mr-1">输入</span> : null}¥{dispText}
                  {dispOut > 0 ? (<><span className="text-[10px] font-normal text-muted-foreground mx-1">· 输出</span>¥{dispOutText}</>) : null}
                  <span className="text-[10px] font-normal text-muted-foreground ml-1">/ {unitText}{u === "second" ? " 起" : ""}</span>
                </>
              </TableCell>
            </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
