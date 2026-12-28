import { useState, useMemo } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Copy, Calculator, Code2, Layers, Check } from "lucide-react"
import type { ModelInfo } from "@/lib/api"
import { getLecModelSpec, type LecModelSpec } from "@/lib/lecModelCatalog"

function fmtYuan(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "0.00"
  if (v < 0.001) return v.toFixed(6).replace(/0+$/, "").replace(/\.$/, "")
  if (v < 0.1) return v.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")
  return v.toFixed(2)
}

function buildCodeSnippets(model: ModelInfo, spec?: LecModelSpec) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://huanyingai.cn"
  const ep = spec?.endpoint || (model.kind === "text" ? "/v1/chat/completions" : model.kind === "image" ? "/v1/images/generations" : "/v1/videos")
  const url = `${origin}${ep}`

  let payload: Record<string, unknown>
  if (model.kind === "text") {
    payload = {
      model: model.id,
      messages: [
        { role: "system", content: "你是一个专业助手。" },
        { role: "user", content: "请帮我写一段 15 秒短剧开场分镜。" },
      ],
      stream: false,
    }
  } else if (model.kind === "image") {
    payload = {
      model: model.id,
      prompt: "电影感古风少女特写，柔和侧逆光，8K 高细节",
      aspect_ratio: spec?.specs.aspectRatios?.[0] || "1:1",
      ...(spec?.specs.resolutions?.length ? { resolution: spec.specs.resolutions[0] } : {}),
    }
  } else if (model.id.includes("upscale") || model.id.includes("ups-")) {
    payload = {
      model: model.id,
      tier: model.id.includes("-s") ? "standard" : "fast",
      resolution: spec?.specs.resolutions?.[0] || "1080p",
      fps: model.id.includes("60") ? 60 : 30,
      duration: 10,
      videos: ["https://example.com/source.mp4"],
    }
  } else {
    payload = {
      model: model.id,
      prompt: "镜头缓慢推进，雨夜霓虹街道，电影级光影质感",
      resolution: spec?.specs.resolutions?.includes("720p") ? "720p" : (spec?.specs.resolutions?.[0] || "720p"),
      aspect_ratio: spec?.specs.aspectRatios?.[0] || "16:9",
      duration: 5,
      images: ["https://example.com/ref.png"],
    }
  }

  const jsonBody = JSON.stringify(payload, null, 2)
  const curl = `curl -X POST "${url}" \\\n  -H "Authorization: Bearer $DOUYA_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${jsonBody}'`
  const python = `import requests\n\nresp = requests.post(\n    "${url}",\n    headers={"Authorization": "Bearer YOUR_API_KEY"},\n    json=${jsonBody.replace(/\bfalse\b/g, "False").replace(/\btrue\b/g, "True")},\n    timeout=120,\n)\nprint(resp.json())`
  const js = `const res = await fetch("${url}", {\n  method: "POST",\n  headers: {\n    "Authorization": "Bearer YOUR_API_KEY",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify(${jsonBody}),\n});\nconsole.log(await res.json());`

  return { url, curl, python, js }
}

const UPSCALE_TIER_LABEL: Record<string, string> = {
  fast: "极速档 (fast)",
  standard: "标准档 (standard)",
  professional: "专业档 (professional)",
  generative: "大模型档 (generative)",
}

export function ModelDetailDialog({
  model,
  cnName,
  sell,
  open,
  onOpenChange,
  onCopy,
}: {
  model: ModelInfo | null
  cnName: string
  sell: number
  open: boolean
  onOpenChange: (v: boolean) => void
  onCopy: (text: string, label: string) => void
}) {
  const [codeLang, setCodeLang] = useState<"curl" | "python" | "js">("curl")
  const [copiedKey, setCopiedKey] = useState("")
  // 费用试算器状态
  const [calcInTok, setCalcInTok] = useState(100000)
  const [calcOutTok, setCalcOutTok] = useState(20000)
  const [calcDur, setCalcDur] = useState(10)
  const [calcTierIdx, setCalcTierIdx] = useState(0)
  const [upTier, setUpTier] = useState("fast")
  const [upRes, setUpRes] = useState("1080p")
  const [upFps, setUpFps] = useState("30")

  const spec = model ? getLecModelSpec(model.id) : undefined
  const snippets = useMemo(() => (model ? buildCodeSnippets(model, spec) : null), [model, spec])

  if (!model || !snippets) return null

  const copyWithFeedback = (text: string, key: string, label: string) => {
    onCopy(text, label)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(""), 1500)
  }

  // 计算试算费用
  let estCost = sell
  let estFormula = ""
  if (spec?.llmTiers?.length) {
    const useLong = spec.llmTiers.length > 1 && calcInTok > 272000
    const row = useLong ? spec.llmTiers[1] : spec.llmTiers[0]
    estCost = (calcInTok * row.inputPer1M + calcOutTok * row.outputPer1M) / 1_000_000
    estFormula = `${row.tier}：(${(calcInTok / 1000).toFixed(0)}K × ¥${row.inputPer1M}/1M) + (${(calcOutTok / 1000).toFixed(0)}K × ¥${row.outputPer1M}/1M)`
  } else if (spec?.upscaleMatrix) {
    const tierObj = spec.upscaleMatrix[upTier] || spec.upscaleMatrix.fast
    const resKeys = Object.keys(tierObj)
    const activeRes = tierObj[upRes] ? upRes : resKeys[0]
    const fpsObj = tierObj[activeRes]
    const unitP = fpsObj[upFps] ?? fpsObj["30"] ?? 0
    estCost = unitP * calcDur
    estFormula = `${UPSCALE_TIER_LABEL[upTier] || upTier} · ${activeRes} · ${upFps}fps：¥${fmtYuan(unitP)}/秒 × ${calcDur}秒`
  } else if (spec?.tiers?.length) {
    const row = spec.tiers[Math.min(calcTierIdx, spec.tiers.length - 1)]
    if (spec.billingType === "second") {
      estCost = row.price * calcDur
      estFormula = `${row.label}：¥${fmtYuan(row.price)}/秒 × ${calcDur}秒`
    } else {
      estCost = row.price
      estFormula = `${row.label}：¥${fmtYuan(row.price)}/${row.unit}（一口价）`
    }
  } else if (model.kind === "text") {
    const in1M = sell * 1000
    const out1M = (Number(model.out_price) || sell) * 1000
    estCost = (calcInTok * in1M + calcOutTok * out1M) / 1_000_000
    estFormula = `输入 ¥${fmtYuan(in1M)}/1M + 输出 ¥${fmtYuan(out1M)}/1M`
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto bg-card border-border">
        <DialogHeader>
          <div className="flex items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-xl font-bold text-foreground">{cnName}</DialogTitle>
              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                <code className="rounded bg-muted px-2 py-0.5 text-xs font-mono text-muted-foreground">
                  {model.id}
                </code>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-xs"
                  onClick={() => copyWithFeedback(model.id, "id", "模型 ID ")}
                >
                  {copiedKey === "id" ? <Check className="h-3 w-3 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                  复制 ID
                </Button>
                <Badge variant="secondary" className="text-xs">
                  {model.kind === "text" ? "大语言模型" : model.kind === "image" ? "图像生成" : "视频 / 超分"}
                </Badge>
              </div>
            </div>
          </div>
          {spec?.summary && (
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{spec.summary}</p>
          )}
        </DialogHeader>

        <Tabs defaultValue="overview" className="mt-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="overview" className="gap-1.5">
              <Layers className="h-4 w-4" /> 概览与分规格价格
            </TabsTrigger>
            <TabsTrigger value="api" className="gap-1.5">
              <Code2 className="h-4 w-4" /> API 调用与参数
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: 概览 + 完整分规格价格 + 交互式试算器 */}
          <TabsContent value="overview" className="space-y-5 mt-4">
            {/* 1. LLM 分档价格表 */}
            {spec?.llmTiers && (
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="bg-muted/50 px-4 py-2 text-xs font-semibold text-foreground">
                  Token 精确计费表（人民币 / 百万 Token）
                </div>
                <table className="w-full text-xs">
                  <thead className="border-b border-border bg-muted/20 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left">档位</th>
                      <th className="px-3 py-2 text-left">适用条件</th>
                      <th className="px-3 py-2 text-right">输入价</th>
                      <th className="px-3 py-2 text-right">输出价</th>
                      <th className="px-3 py-2 text-right">缓存读</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {spec.llmTiers.map((t) => (
                      <tr key={t.tier}>
                        <td className="px-3 py-2.5 font-medium text-foreground">{t.tier}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">{t.condition}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-primary">¥{fmtYuan(t.inputPer1M)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-primary">¥{fmtYuan(t.outputPer1M)}</td>
                        <td className="px-3 py-2.5 text-right text-muted-foreground">
                          {t.cacheReadPer1M ? `¥${fmtYuan(t.cacheReadPer1M)}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 2. 视频超分 60 档矩阵 */}
            {spec?.upscaleMatrix && (
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="bg-muted/50 px-4 py-2.5 flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-semibold text-foreground">全规格超分价目表（元 / 秒）</span>
                  <div className="flex gap-1 flex-wrap">
                    {Object.keys(spec.upscaleMatrix).map((k) => (
                      <button
                        key={k}
                        onClick={() => setUpTier(k)}
                        className={`px-2.5 py-1 rounded-md text-xs transition ${
                          upTier === k
                            ? "bg-primary text-primary-foreground font-medium"
                            : "bg-background border border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {UPSCALE_TIER_LABEL[k] || k}
                      </button>
                    ))}
                  </div>
                </div>
                <table className="w-full text-xs">
                  <thead className="border-b border-border bg-muted/20 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left">分辨率</th>
                      <th className="px-3 py-2 text-right">30 fps</th>
                      <th className="px-3 py-2 text-right">60 fps</th>
                      <th className="px-3 py-2 text-right">120 fps</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {Object.entries(spec.upscaleMatrix[upTier] || {}).map(([res, fpsMap]) => (
                      <tr key={res}>
                        <td className="px-3 py-2 font-mono font-medium uppercase">{res}</td>
                        <td className="px-3 py-2 text-right font-semibold text-primary">¥{fmtYuan(fpsMap["30"])}</td>
                        <td className="px-3 py-2 text-right font-semibold text-primary">¥{fmtYuan(fpsMap["60"])}</td>
                        <td className="px-3 py-2 text-right font-semibold text-primary">¥{fmtYuan(fpsMap["120"])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 3. 视频 / 生图分规格价格网格 */}
            {spec?.tiers && !spec.upscaleMatrix && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-foreground">分规格定价</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {spec.tiers.map((t, idx) => (
                    <button
                      key={t.label}
                      onClick={() => setCalcTierIdx(idx)}
                      className={`rounded-xl border p-3 text-left transition ${
                        calcTierIdx === idx
                          ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                          : "border-border bg-background hover:border-primary/40"
                      }`}
                    >
                      <div className="text-xs text-muted-foreground">{t.label}</div>
                      <div className="mt-1 text-lg font-bold text-primary">
                        ¥{fmtYuan(t.price)}
                        <span className="text-xs font-normal text-muted-foreground"> / {t.unit}</span>
                      </div>
                      {t.note && <div className="mt-0.5 text-[11px] text-muted-foreground">{t.note}</div>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. 交互式费用试算器（仿 Lec API） */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Calculator className="h-4 w-4 text-primary" /> 费用试算器
              </div>

              {model.kind === "text" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">输入 Token 数</Label>
                    <Input
                      type="number"
                      min={0}
                      step={10000}
                      value={calcInTok}
                      onChange={(e) => setCalcInTok(Math.max(0, Number(e.target.value) || 0))}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">输出 Token 数</Label>
                    <Input
                      type="number"
                      min={0}
                      step={5000}
                      value={calcOutTok}
                      onChange={(e) => setCalcOutTok(Math.max(0, Number(e.target.value) || 0))}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              ) : spec?.upscaleMatrix ? (
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">目标分辨率</Label>
                    <select
                      value={upRes}
                      onChange={(e) => setUpRes(e.target.value)}
                      className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                    >
                      {Object.keys(spec.upscaleMatrix[upTier] || {}).map((r) => (
                        <option key={r} value={r}>{r.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">目标帧率</Label>
                    <select
                      value={upFps}
                      onChange={(e) => setUpFps(e.target.value)}
                      className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                    >
                      <option value="30">30 fps</option>
                      <option value="60">60 fps</option>
                      <option value="120">120 fps</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">视频秒数</Label>
                    <Input
                      type="number"
                      min={1}
                      max={3600}
                      value={calcDur}
                      onChange={(e) => setCalcDur(Math.max(1, Number(e.target.value) || 1))}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              ) : spec?.billingType === "second" ? (
                <div className="flex items-center gap-3">
                  <Label className="text-xs shrink-0">视频时长（秒）</Label>
                  <Input
                    type="number"
                    min={1}
                    max={60}
                    value={calcDur}
                    onChange={(e) => setCalcDur(Math.max(1, Number(e.target.value) || 1))}
                    className="h-8 w-28 text-xs"
                  />
                </div>
              ) : null}

              <div className="flex items-baseline justify-between pt-2 border-t border-border/60">
                <span className="text-xs text-muted-foreground">{estFormula || "按所选规格精确计费"}</span>
                <span className="text-xl font-bold text-primary">≈ ¥{fmtYuan(estCost)}</span>
              </div>
            </div>

            {/* 5. 模型能力规格摘要 */}
            {spec?.specs && (
              <div className="rounded-xl border border-border p-4 space-y-2 text-xs">
                <div className="font-semibold text-foreground">规格与能力限制</div>
                {spec.specs.resolutions && (
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-20 shrink-0">分辨率</span>
                    <span className="text-foreground font-mono">{spec.specs.resolutions.join(" / ")}</span>
                  </div>
                )}
                {spec.specs.aspectRatios && (
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-20 shrink-0">支持画幅</span>
                    <span className="text-foreground font-mono">{spec.specs.aspectRatios.join(" / ")}</span>
                  </div>
                )}
                {spec.specs.durations && (
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-20 shrink-0">时长范围</span>
                    <span className="text-foreground">{spec.specs.durations}</span>
                  </div>
                )}
                {spec.specs.refLimits && (
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-20 shrink-0">参考素材</span>
                    <span className="text-foreground">{spec.specs.refLimits}</span>
                  </div>
                )}
                {spec.specs.extraParams && (
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-20 shrink-0">扩展能力</span>
                    <span className="text-foreground">{spec.specs.extraParams}</span>
                  </div>
                )}
                {spec.specs.billingNote && (
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-20 shrink-0">计费说明</span>
                    <span className="text-foreground">{spec.specs.billingNote}</span>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          {/* Tab 2: API Endpoint + 三语言调用代码 */}
          <TabsContent value="api" className="space-y-4 mt-4">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Badge className="bg-primary text-primary-foreground text-[11px] shrink-0">POST</Badge>
                <code className="text-xs font-mono text-foreground truncate">{snippets.url}</code>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs shrink-0"
                onClick={() => copyWithFeedback(snippets.url, "url", "接口地址 ")}
              >
                {copiedKey === "url" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </Button>
            </div>

            <div className="rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between bg-muted/50 px-3 py-2 border-b border-border">
                <div className="flex gap-1">
                  {(["curl", "python", "js"] as const).map((lang) => (
                    <button
                      key={lang}
                      onClick={() => setCodeLang(lang)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                        codeLang === lang
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {lang === "curl" ? "cURL" : lang === "python" ? "Python" : "JavaScript"}
                    </button>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => copyWithFeedback(snippets[codeLang], "code", "调用代码 ")}
                >
                  {copiedKey === "code" ? <Check className="h-3.5 w-3.5 mr-1" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                  复制代码
                </Button>
              </div>
              <pre className="p-4 text-xs font-mono overflow-x-auto bg-background text-foreground leading-relaxed">
                {snippets[codeLang]}
              </pre>
            </div>

            <div className="rounded-lg bg-muted/30 border border-border p-3 text-xs text-muted-foreground space-y-1">
              <div>• 鉴权方式：请求头传入 <code className="text-foreground">Authorization: Bearer 你的豆芽API密钥</code></div>
              {model.kind === "video" && (
                <div>• 异步查询：提交返回 <code className="text-foreground">task_id</code> 后，轮询 <code className="text-foreground">GET {typeof window !== "undefined" ? window.location.origin : "https://huanyingai.cn"}/v1/videos/&#123;task_id&#125;</code> 获取成片直链。</div>
              )}
              {model.kind === "text" && (
                <div>• 兼容主流客户端：OpenAI SDK / Cherry Studio / Cursor / Claude Code 均可直接将 Base URL 设为当前域名 + <code className="text-foreground">/v1</code>。</div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
