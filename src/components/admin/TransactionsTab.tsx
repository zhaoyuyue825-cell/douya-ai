import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Search, RefreshCw, Play } from "lucide-react"
import type { AdminTransaction } from "@/pages/Admin/useAdmin"
import { assetUrl } from "@/lib/api"

function fmtMoney(n: number) {
  return `¥${Number(n || 0).toFixed(2)}`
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
      <Button size="sm" variant="outline" onClick={doCopy} className="shrink-0">
        {copied ? "已复制" : "复制地址"}
      </Button>
      <a href={url} target="_blank" rel="noreferrer" className="text-xs text-primary underline shrink-0 whitespace-nowrap">
        新窗口打开
      </a>
    </div>
  )
}

function txDisplayName(t: AdminTransaction): string {
  if (t.username && t.username.trim()) return t.username
  if (t.useremail && t.useremail.trim()) return t.useremail
  return t.user || "-"
}

function TypeBadge({ t }: { t: AdminTransaction["type"] }) {
  if (t === "charge")
    return <Badge className="bg-primary/15 text-primary border-primary/20">充值</Badge>
  if (t === "consume") return <Badge variant="destructive">消费</Badge>
  return <Badge variant="secondary">退款</Badge>
}

function Pager(props: {
  page: number
  pageSize: number
  total: number
  onPage: (p: number) => void
}) {
  const { page, pageSize, total, onPage } = props
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-3 text-sm">
      <span className="text-muted-foreground">共 {total} 条 · 第 {page} / {totalPages} 页</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          上一页
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          下一页
        </Button>
      </div>
    </div>
  )
}

export function TransactionsTab(props: {
  transactions: AdminTransaction[]
  total: number
  loading: boolean
  page: number
  pageSize: number
  txUser: string
  onTxUserChange: (v: string) => void
  onPageChange: (p: number) => void
  onReload: () => void
}) {
  const {
    transactions,
    total,
    loading,
    page,
    pageSize,
    txUser,
    onTxUserChange,
    onPageChange,
    onReload,
  } = props

  const [preview, setPreview] = useState<string | null>(null)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">交易流水</h2>
        <p className="text-sm text-muted-foreground mt-1">全部用户的充值、消费、退款记录</p>
      </div>

      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="text-base">流水列表</CardTitle>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                className="pl-8 w-full sm:w-64"
                placeholder="按用户名 / 邮箱 / ID 筛选"
                value={txUser}
                onChange={(e) => onTxUserChange(e.target.value)}
              />
            </div>
            <Button variant="outline" size="icon" onClick={onReload} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto table-responsive">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>用户</TableHead>
                  <TableHead>类型</TableHead>
                  <TableHead className="text-right">金额</TableHead>
                  <TableHead className="hidden sm:table-cell">模型</TableHead>
                  <TableHead className="hidden 2xl:table-cell">备注</TableHead>
                  <TableHead className="text-right">结果</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && transactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      加载中…
                    </TableCell>
                  </TableRow>
                ) : transactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      没有记录
                    </TableCell>
                  </TableRow>
                ) : (
                  transactions.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                        {new Date(t.created).toLocaleString("zh-CN")}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-sm">{txDisplayName(t)}</span>
                          {t.useremail && t.username && t.useremail !== t.username && (
                            <span className="text-xs text-muted-foreground">{t.useremail}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <TypeBadge t={t.type} />
                      </TableCell>
                      <TableCell
                        className={`text-right font-semibold whitespace-nowrap ${
                          t.type === "consume" ? "text-destructive" : "text-primary"
                        }`}
                      >
                        {t.type === "consume" ? "-" : "+"}
                        {fmtMoney(t.amount)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono hidden sm:table-cell">
                        {t.model_slug || "-"}
                      </TableCell>
                      <TableCell className="text-sm max-w-[180px] truncate hidden 2xl:table-cell" title={t.remark}>
                        {t.remark || "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        {t.result_url ? (
                          <button
                            type="button"
                            onClick={() => setPreview(assetUrl(t.result_url))}
                            title={isVideoUrl(assetUrl(t.result_url)) ? "点开播放视频" : "点开看大图"}
                            className="inline-block rounded-md overflow-hidden border border-border hover:ring-2 hover:ring-primary transition"
                          >
                            {isVideoUrl(assetUrl(t.result_url)) ? (
                              <span className="flex w-12 h-12 items-center justify-center bg-black/80">
                                <Play className="w-4 h-4 text-primary" />
                              </span>
                            ) : (
                              <img
                                src={assetUrl(t.result_url)}
                                alt="result"
                                className="w-12 h-12 object-cover"
                                loading="lazy"
                              />
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="border-t border-border px-2">
            <Pager page={page} pageSize={pageSize} total={total} onPage={onPageChange} />
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>结果预览</DialogTitle>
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
    </div>
  )
}
