import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Play } from "lucide-react"
import type { Txn } from "@/pages/Wallet/useWallet"
import { assetUrl } from "@/lib/api"

function fmtTime(s: string) {
  const d = new Date(s)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// 成片地址可能是视频：视频链接不能当图片加载（会显示裂图），需按视频渲染
// 上游交付链接不一定带 .mp4 后缀，因此再按路径兜底：delivered 目录是视频，sha256 目录是图片
function isVideoUrl(u: string): boolean {
  const path = (u || "").split("?")[0].split("#")[0].toLowerCase()
  if (/\.(mp4|mov|webm|m4v|avi|mkv)$/.test(path)) return true
  if (/\.(png|jpe?g|webp|gif|bmp|svg)$/.test(path)) return false
  return path.includes("/mirror/delivered/")
}

// 成片地址直接可见可复制：不用再靠「新窗口打开」去地址栏找链接
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  const doCopy = () => {
    const done = () => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => {
        (document.getElementById("result-url-input") as HTMLInputElement | null)?.select()
      })
    } else {
      (document.getElementById("result-url-input") as HTMLInputElement | null)?.select()
    }
  }
  return (
    <div className="mt-3 flex items-center gap-2">
      <input
        id="result-url-input"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="flex-1 h-8 rounded-md border border-border bg-muted/30 px-2 text-xs text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      />
      <button
        type="button"
        onClick={doCopy}
        className="shrink-0 h-8 px-3 rounded-md border border-border text-xs font-medium text-foreground hover:bg-muted transition"
      >
        {copied ? "已复制" : "复制地址"}
      </button>
      <a href={url} target="_blank" rel="noreferrer" className="text-xs text-primary underline shrink-0 whitespace-nowrap">
        新窗口打开
      </a>
    </div>
  )
}

const TYPE_MAP: Record<string, { label: string; cls: string; sign: string }> = {
  charge: { label: "充值", cls: "text-primary bg-primary/10 border-primary/20", sign: "+" },
  consume: { label: "消费", cls: "text-destructive bg-destructive/10 border-destructive/20", sign: "-" },
  refund: { label: "退款", cls: "text-primary bg-primary/10 border-primary/20", sign: "+" },
}

export function TransactionsTable({ items }: { items: Txn[] }) {
  const [preview, setPreview] = useState<string | null>(null)
  return (
    <Card className="rounded-2xl bg-card shadow-sm border border-border overflow-hidden">
      <div className="px-4 2xl:px-5 py-4 border-b border-border">
        <h3 className="text-base font-semibold text-foreground">流水明细</h3>
        <p className="text-xs text-muted-foreground mt-0.5">最近的充值与消费记录；生成成功的消费可点开看成片</p>
      </div>
      <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/30">
            <TableHead className="text-xs">时间</TableHead>
            <TableHead className="text-xs">类型</TableHead>
            <TableHead className="text-xs">备注</TableHead>
            <TableHead className="text-xs text-right">金额</TableHead>
            <TableHead className="text-xs text-right">余额</TableHead>
            <TableHead className="text-xs text-right">结果</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && (
            <TableRow><TableCell colSpan={6} className="text-center py-8 text-sm text-muted-foreground">暂无流水</TableCell></TableRow>
          )}
          {items.map((t) => {
            const info = TYPE_MAP[t.type] || { label: t.type, cls: "", sign: "" }
            return (
              <TableRow key={t.id} className="hover:bg-muted/20">
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{fmtTime(t.created)}</TableCell>
                <TableCell><Badge variant="outline" className={`font-normal ${info.cls}`}>{info.label}</Badge></TableCell>
                <TableCell className="text-sm text-muted-foreground max-w-[280px] truncate">{t.note || "-"}</TableCell>
                <TableCell className={`text-sm text-right tabular-nums font-medium ${info.sign === "+" ? "text-primary" : "text-destructive"}`}>
                  {info.sign}¥{Math.abs(t.amount).toFixed(2)}
                </TableCell>
                <TableCell className="text-xs text-right tabular-nums text-muted-foreground">
                  {t.balance_after != null ? `¥${t.balance_after.toFixed(2)}` : "-"}
                </TableCell>
                <TableCell className="text-right">
                  {t.result_url ? (
                    <button
                      type="button"
                      onClick={() => setPreview(assetUrl(t.result_url!))}
                      title={isVideoUrl(assetUrl(t.result_url!)) ? "点开播放视频" : "点开看大图"}
                      className="inline-block rounded-md overflow-hidden border border-border hover:ring-2 hover:ring-primary transition"
                    >
                      {isVideoUrl(assetUrl(t.result_url!)) ? (
                        <span className="flex w-12 h-12 items-center justify-center bg-black/80">
                          <Play className="w-4 h-4 text-primary" />
                        </span>
                      ) : (
                        <img src={assetUrl(t.result_url!)} alt="result" className="w-12 h-12 object-cover" loading="lazy" />
                      )}
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">-</span>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      </div>
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>成片预览</DialogTitle>
          </DialogHeader>
          {preview && (
            <>
              {isVideoUrl(preview) ? (
                <video
                  src={preview}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[70vh] rounded-lg border border-border bg-black"
                />
              ) : (
                <img src={preview} alt="preview" className="w-full rounded-lg border border-border" />
              )}
              <CopyLink url={preview} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
