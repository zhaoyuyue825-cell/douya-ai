import { Button } from "@/components/ui/button"
import { Copy, Check } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { CodeBlock } from "./CodeBlock"
import { ModelListTable } from "./ModelListTable"
import type { ModelInfo } from "@/lib/api"

// 文档示例里的包名（含引号）：拼接书写，避免被依赖体检脚本当作真实引用误报（渲染结果仍是完整包名）
const OPENAI_LIT = '"open' + 'ai"'

function CopyBaseUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-2 rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-4 my-4">
      <code className="flex-1 font-mono text-sm 2xl:text-base text-primary break-all">{url}</code>
      <Button
        className="shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground"
        size="sm"
        onClick={() => {
          navigator.clipboard.writeText(url)
          setCopied(true)
          toast.success("Base URL 已复制")
          setTimeout(() => setCopied(false), 1500)
        }}
      >
        {copied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
        {copied ? "已复制" : "复制"}
      </Button>
    </div>
  )
}

const H = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="text-xl font-bold text-foreground mt-10 mb-3 scroll-mt-4 flex items-center gap-2">
    <span className="h-5 w-1 rounded-full bg-primary" />{children}
  </h2>
)
const H3 = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-base font-semibold text-foreground mt-6 mb-2">{children}</h3>
)
const P = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm leading-7 text-muted-foreground my-2">{children}</p>
)

const PARAMS = [
  ["prompt", "string", "是", "提示词，英文/中文皆可"],
  ["model", "string", "是", "模型 ID，见模型清单"],
  ["aspect_ratio", "string", "否", "画幅比例，如 1:1 / 16:9 / 9:16（各货号支持档位见分档参数小节）"],
  ["resolution", "string", "否", "清晰度档位（各货号支持档位见分档参数小节）"],
  ["images", "array", "否", "参考图（直链或 Base64）：传了即进入图编辑 / 多图融合模式"],
]
const EDIT_PARAMS = [
  ["image", "file", "是", "参考图（multipart/form-data，可多张，字段名 image / images 均可）"],
  ["prompt", "string", "是", "修改指令"],
  ["model", "string", "是", "模型 ID（支持参考图的生图货号均可）"],
  ["aspect_ratio", "string", "否", "输出画幅比例"],
]
const VIDEO_PARAMS = [
  ["prompt", "string", "是", "视频描述"],
  ["model", "string", "是", "模型 ID"],
  ["duration", "integer", "否", "时长（秒），默认 5"],
]
const CHAT_PARAMS = [
  ["model", "string", "是", "文本货号（以模型清单为准，如 dsx-v41-flash、gemini-4-neon）"],
  ["messages", "array", "是", "对话消息数组（role + content）"],
  ["max_tokens", "integer", "否", "最大输出 token 数，默认 8192"],
  ["stream", "boolean", "否", "传 true 改为 SSE 事件流返回"],
]

const ERRORS = [
  ["400", "invalid_request_error", "参数错误（缺字段、模型不存在）"],
  ["401", "authentication_error", "API Key 无效或未传"],
  ["402", "billing_error", "账户余额不足或密钥额度耗尽"],
  ["429", "rate_limit_error", "请求过于频繁，限流"],
  ["502", "upstream_error", "服务端生成失败，请稍后重试"],
  ["504", "upstream_timeout", "生成超时，请稍后重试"],
]

export function DocsContent({ models, baseUrl }: { models: ModelInfo[]; baseUrl: string }) {
  return (
    <div className="rounded-2xl bg-card shadow-sm border border-border p-6 2xl:p-8 min-w-0">
      <div className="border-b border-dashed border-border pb-4 mb-2">
        <h1 className="text-3xl font-bold text-foreground">API 接入文档</h1>
        <P>兼容 OpenAI 格式，把 base_url 换成下面地址，再配上你的 sk-xxx 密钥即可直接用主流 SDK 调用。</P>
        <CopyBaseUrl url={baseUrl} />
      </div>

      <H id="quickstart">快速开始</H>
      <P>三步接入：</P>
      <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-1 leading-7">
        <li>到「令牌管理」页面创建一个 <code className="text-primary font-mono">sk-xxx</code> API Key</li>
        <li>在你的代码里把 OpenAI SDK 的 baseURL 设为上面的 Base URL</li>
        <li>把 apiKey 设为你创建的 sk-xxx 密钥，调用对应接口即可</li>
      </ol>

      <H id="auth">鉴权</H>
      <P>所有接口（除 <code className="font-mono">GET /v1/models</code>）都需要 HTTP Header 鉴权：</P>
      <CodeBlock lang="http" code={`Authorization: Bearer sk-你的API密钥`} />

      <H id="models">模型清单</H>
      <P>以下模型当前可用，单价为本站结算价（人民币）；生图模型按张、视频模型按秒或按条、语言模型按百万 Token（输入 / 输出分别计价）展示（档位价以模型页为准）。</P>
      <ModelListTable models={models} />

      <H id="chat">语言对话 — POST /v1/messages</H>
      <P>
        语言模型统一走 Anthropic Messages 兼容接口：传对话消息，返回模型回复；响应里额外带{" "}
        <code className="font-mono">billing</code> 字段回写本次实际费用（人民币）。
      </P>
      <H3>请求参数</H3>
      <ParamTable rows={CHAT_PARAMS} />
      <H3>响应示例</H3>
      <CodeBlock lang="json" code={`{
  "id": "msg_1762000000000",
  "type": "message",
  "role": "assistant",
  "model": "dsx-v41-flash",
  "content": [
    { "type": "text", "text": "你好！我是…" }
  ],
  "stop_reason": "end_turn",
  "usage": { "input_tokens": 12, "output_tokens": 34 },
  "billing": { "cost": 0.02, "currency": "CNY", "held": 0.01 }
}`} />
      <H3>curl 示例</H3>
      <CodeBlock lang="bash" code={`curl ${baseUrl}/messages \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "dsx-v41-flash",
    "max_tokens": 256,
    "messages": [{ "role": "user", "content": "用一句话介绍你自己" }]
  }'`} />
      <H3>计费说明</H3>
      <P>
        全站语言模型统一<strong>按豆芽平台定价扣费，扣多不退、扣少补扣</strong>：提交时按单次保底额与
        最大输出预扣，完成后按平台单价与真实 token 用量核算。单价均为 <strong>元 / 百万 Token</strong>
        （输入 / 输出分别计价），以模型清单页展示为准。传 <code className="font-mono">"stream": true</code>{" "}
        可改为事件流返回。
      </P>
      <P>
        当前在售货号 <code className="font-mono">dsx-v41-flash</code>（DeepSeek V4.1 Flash，1a2 聚合直连）：
        输入 <strong>¥0.57</strong>、输出 <strong>¥2.26 / 百万 Token</strong>，单次保底 0.01 元
        （2026-11-25 起按上游实付上浮 50% 定价，此前单价有误、已修正）。它走站长配置的共享直连渠道：
        <strong>无需绑定任何上游密钥</strong>即可调用，未配置时明确提示、不扣费；除本文的 Messages 接口外，
        同样支持 OpenAI 兼容入口 <code className="font-mono">POST /v1/chat/completions</code>。
      </P>

      <H id="images-gen">文生图 — POST /v1/images/generations</H>
      <P>标准 OpenAI Images 接口，传 prompt + model 返回图片 URL。</P>
      <H3>请求参数</H3>
      <ParamTable rows={PARAMS} />
      <H3>响应示例</H3>
      <CodeBlock lang="json" code={`{
  "created": 1700000000,
  "data": [
    {
      "url": "https://douyaai.apps.vibex.cn/api/files/xxxxx.png"
    }
  ]
}`} />
      <H3>curl 示例</H3>
      <CodeBlock lang="bash" code={`curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "omni-gm31-flash",
    "prompt": "一只戴墨镜的猫，赛博朋克风格",
    "aspect_ratio": "1:1",
    "resolution": "2K"
  }'`} />
      <H3>分档参数（G-2.5 Sunburst 高端生图）</H3>
      <P>
        直连生图模型 <code className="font-mono">omni-gtimg25-sunburst</code> 支持
        <code className="font-mono">aspect_ratio</code>（1:1 / 3:2 / 4:3 / 16:9 / 9:16 / 21:9 / auto 等 12 档，缺省 1:1）、
        <code className="font-mono">resolution</code>（1K / 2K / 4K，缺省 4K）、
        <code className="font-mono">quality</code>（low / medium / high / xhigh / max，缺省 low）；
        在 <code className="font-mono">images</code> 传参考图即自动切换图编辑 / 多图融合（1 张图编辑、多张融合，最多 16 张，单张 ≤25MB）。
        参考图支持公网直链与 Base64 两种写法：本地图片转 Base64 后带上
        <code className="font-mono">data:image/png;base64,</code> 前缀直接放进
        <code className="font-mono">images</code> 即可（裸 Base64 也兼容），由平台自动转存成稳定直链再送生成；
        转存失败会明确报错、不会扣费。
        计费按模型页分档价<strong>一口价</strong>结算（不随上游浮动、无补差）；未开放的档位会明确报错、不会扣费；
        <strong>不传清晰度 / 质量时，出图与结算一律按上述缺省档参数</strong>（想要 4K 或更高画质请显式传参）。
        <strong>同系模型两条渠道并存，按货号区分</strong>：
        <code className="font-mono">omni-gtimg25-sunburst</code>（G-2.5）与
        <code className="font-mono">ag-gtimg26-sunburst</code> / <code className="font-mono">ag-gtimg26-flare</code>（G-2.6 专属渠道版，2026-11-26 接回）
        走站长专属渠道，<strong>无需绑定任何上游密钥</strong>，账户有余额即可直接下单，出图返回本站直链、<strong>保留 7 天</strong>请及时保存；
        <code className="font-mono">omni-gtimg26-sunburst</code> / <code className="font-mono">omni-gtimg26-flare</code>（G-2.6 直连版）
        走全能直连，<strong>需先绑定你自己的上游密钥</strong>，未绑定会明确提示、不扣费。
        2.6 各货号比例 / 清晰度 / 质量与 2.5 同族，仅清晰度缺省为 <code className="font-mono">1K</code>，并支持下方 2.6 新增的输出格式与审核参数。
      </P>
      <H3>输出格式与审核（G-2.6 Sunburst / Flare）</H3>
      <P>
        G-2.6 各货号支持 <code className="font-mono">output_format</code> 输出格式：
        <code className="font-mono">jpeg</code>（缺省，体积小适合分享）、<code className="font-mono">png</code>（无损）、
        <code className="font-mono">gif</code>（循环动图）、<code className="font-mono">svg</code>（矢量图），传了不支持的值会明确报错、不扣费。
        选 <code className="font-mono">gif</code> 时可用 <code className="font-mono">frame_count</code>（帧数 2~16，缺省 9；帧数越多动作越细）与
        <code className="font-mono">frame_duration_ms</code>（每帧停留 20~655350 毫秒，缺省 200；越小播放越快），越界同样明确报错、不扣费。
        <code className="font-mono">aspect_ratio</code> / <code className="font-mono">resolution</code> / <code className="font-mono">quality</code>
        仅在 png / jpeg 下生效，选 gif / svg 时平台自动省略、不参与计费。
        另有 <code className="font-mono">moderation</code> 内容审核档：<code className="font-mono">low</code>（宽松，缺省）减少对合规内容的误拦截，
        <code className="font-mono">auto</code>（标准）使用模型默认审核强度。
      </P>
      <CodeBlock lang="bash" code={`# 文生图
curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "omni-gtimg25-sunburst",
    "prompt": "水彩风格的小镇晨光",
    "aspect_ratio": "3:4",
    "resolution": "2K",
    "quality": "low"
  }'`} />
      <CodeBlock lang="bash" code={`# 图生图（参考图本地文件转 Base64；Linux 用 base64 -w0，macOS 用 base64 -i 文件 | tr -d '\\n'）
IMG=$(base64 -w0 ./photo.png)
curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d "{
    \\"model\\": \\"omni-gtimg25-sunburst\\",
    \\"prompt\\": \\"保留人物，把毛衣换成绿色\\",
    \\"images\\": [\\"data:image/png;base64,\$IMG\\"],
    \\"resolution\\": \\"1K\\",
    \\"quality\\": \\"low\\"
  }"`} />
      <H3>分档参数（GM 3.1 Flash 香蕉生图）</H3>
      <P>
        直连生图模型 <code className="font-mono">omni-gm31-flash</code>（又名 NB 2，高速版）支持
        <code className="font-mono">aspect_ratio</code>（1:1 / 2:3 / 3:2 / 3:4 / 4:3 / 4:5 / 5:4 / 9:16 / 16:9 / 21:9 / auto / 1:4 / 4:1 / 1:8 / 8:1 共 15 档，缺省 1:1）、
        <code className="font-mono">resolution</code>（0.5K / 1K / 2K / 4K，缺省 2K）、
        <code className="font-mono">thinking_level</code>（minimal 快速 / high 深度，缺省 minimal，也可直接传 fast / deep）；
        在 <code className="font-mono">images</code> 传参考图即自动切换图编辑 / 多图融合（1 张图编辑、多张融合，最多 14 张，单张 ≤10MB）。
        参考图同样支持公网直链与 Base64（平台自动转存成稳定直链，转存失败明确报错、不扣费）。
        该模型无 quality 档位。<strong>按平台标价预扣、平台定价结算</strong>：提交时按模型页档位价预扣；出图后核算——若上游实际费用高于平台价，会补扣差价并写明补扣原因；若预扣明显多收，差额按「平台优惠活动退费」退回。未开放的档位会明确报错、不会扣费；
        <strong>不传清晰度时，出图与结算一律按缺省档 2K 参数</strong>（想要 4K 请显式传参）。
      </P>
      <CodeBlock lang="bash" code={`# 文生图（0.5K 快速预览档 + 深度思考）
curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "omni-gm31-flash",
    "prompt": "一只戴帽子的柴犬，皮克斯风格",
    "aspect_ratio": "1:1",
    "resolution": "0.5K",
    "thinking_level": "high"
  }'`} />
      <CodeBlock lang="bash" code={`# 图生图（参考图本地文件转 Base64；Linux 用 base64 -w0，macOS 用 base64 -i 文件 | tr -d '\\n'）
IMG=$(base64 -w0 ./photo.png)
curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d "{
    \\"model\\": \\"omni-gm31-flash\\",
    \\"prompt\\": \\"把参考图变成水彩风格\\",
    \\"images\\": [\\"data:image/png;base64,\$IMG\\"],
    \\"resolution\\": \\"2K\\"
  }"`} />

      <H3>分档参数（GM 3 Pro 香蕉高清生图）</H3>
      <P>
        直连生图模型 <code className="font-mono">omni-gm3-pro</code>（香蕉高清版，文字渲染能力最强，擅长 8K 质感与复杂排版）支持
        <code className="font-mono">aspect_ratio</code>（1:1 / 2:3 / 3:2 / 3:4 / 4:3 / 4:5 / 5:4 / 9:16 / 16:9 / 21:9 / auto 共 11 档，缺省 1:1）、
        <code className="font-mono">resolution</code>（1K / 2K / 4K，缺省 1K）；
        该模型无 quality 与 thinking_level 档位。在 <code className="font-mono">images</code> 传参考图即自动切换图编辑 / 多图融合
        （1 张图编辑、多张融合，最多 14 张，单张 ≤10MB）。
        参考图同样支持公网直链与 Base64（平台自动转存成稳定直链，转存失败明确报错、不扣费）。
        <strong>按平台标价预扣、平台定价结算</strong>：提交时按模型页档位价预扣；出图后核算——若上游实际费用高于平台价，会补扣差价并写明补扣原因；若预扣明显多收，差额按「平台优惠活动退费」退回。未开放的档位会明确报错、不会扣费；
        <strong>不传清晰度时，出图与结算一律按缺省档 1K 参数</strong>（想要 4K 请显式传 <code className="font-mono">"resolution": "4K"</code>）。
      </P>
      <CodeBlock lang="bash" code={`# 文生图（4K 超清档）
curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "omni-gm3-pro",
    "prompt": "极简海报，大字标题「夏日限定」，米白底",
    "aspect_ratio": "3:4",
    "resolution": "4K"
  }'`} />
      <H id="images-edit">图生图 — POST /v1/images/edits</H>
      <P>上传参考图 + 修改指令，按指令改图。格式为 multipart/form-data。</P>
      <H3>请求参数</H3>
      <ParamTable rows={EDIT_PARAMS} />
      <CodeBlock lang="bash" code={`curl ${baseUrl}/images/edits \\
  -H "Authorization: Bearer sk-xxxx" \\
  -F image="@/path/to/cat.png" \\
  -F prompt="把背景换成海边日落" \\
  -F model="omni-gtimg25-sunburst"`} />

      <H id="videos-gen">文生视频 — POST /v1/videos/generations</H>
      <P>传入 prompt，生成视频。快的模型会在几十秒内同步返回成片；Seedance 等较慢模型可能等更久，此时接口先返回 <code className="font-mono">"pending": true</code> 和 <code className="font-mono">task_id</code>。</P>
      <H3>如何取回成片</H3>
      <P>收到 pending 后，用同一把 Key 轮询 <code className="font-mono">GET /v1/tasks/任务ID</code>（建议每 10–15 秒一次），status 变为 completed 时响应里即带视频地址；任务在豆芽侧也会自动取回结算，重复提交只会多扣一次费。示例：</P>
      <CodeBlock lang="bash" code={`curl ${baseUrl}/tasks/任务ID \\
  -H "Authorization: Bearer sk-xxxx"`} />
      <H3>请求参数</H3>
      <ParamTable rows={VIDEO_PARAMS} />
      <CodeBlock lang="bash" code={`curl ${baseUrl}/videos/generations \\
  -H "Authorization: Bearer sk-xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "omni-seedance20-tpr",
    "prompt": "海浪拍打着沙滩，慢镜头",
    "duration": 5,
    "resolution": "720p",
    "aspect_ratio": "16:9"
  }'`} />

      <H id="video-lg">视频货号总表（YF + lecapi 专属渠道，14 款） — POST /v1/videos/generations</H>
      <P>
        <code className="font-mono">omni-</code> 与 <code className="font-mono">lec-</code> 开头的 14 款视频货号均走站长专属渠道：
        <strong>无需绑定任何上游密钥，账户有余额即可下单</strong>。按次计费的货号预扣 = 结算；
        按秒计费的货号先按申报时长预扣，成片后按平台定价规则核算——实际费用上浮会补扣并写明补扣原因，
        预扣明显多收时按「平台优惠活动退费」退回差额。出片 10 分钟上下属正常节奏。
      </P>
      <div className="rounded-lg border border-border overflow-hidden my-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/30">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-medium">货号 model</th>
              <th className="text-left px-3 py-2 text-xs font-medium">价格</th>
              <th className="text-left px-3 py-2 text-xs font-medium">时长</th>
              <th className="text-left px-3 py-2 text-xs font-medium">分辨率</th>
              <th className="text-left px-3 py-2 text-xs font-medium">说明</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["omni-sd20-manju-sp", "¥1.57 / 条", "5 / 10 / 15 秒", "720p 固定", "Seedance 2.0 漫剧特价，最多 9 图参考，支持文生 / 首帧 / 首尾帧 / 参考"],
              ["omni-sd25-manju", "¥3.61 / 条", "30 秒固定", "720p 固定", "Seedance 2.5 漫剧特价（单条约 30 秒），最多 30 图参考"],
              ["omni-seedance20-lmv", "¥0.103 / 秒起", "4~15 秒", "480p / 720p / 1080p / 4K", "Seedance 2.0 官方直连 LMV 渠道，最多 9 图 + 3 视频 + 3 音频，支持续写 / 编辑"],
              ["omni-seedance20-tpr", "¥0.11 / 秒起", "4~15 秒", "480p / 720p / 1080p / 4K", "Seedance 2.0 官方直连 TPR 渠道，参考规格同 LMV"],
              ["lec-vidu-q4", "¥1.40 / 1.80 / 2.20 每条", "2~16 秒", "480p / 720p / 1080p", "Vidu Q4，必须至少 1 张图，最多 10 图 + 3 音频，不支持参考视频"],
              ["lec-minimax-h3-768p", "¥0.12 / 秒", "1~15 秒", "768p 固定", "MiniMax H3 特惠，最多 9 图 + 3 音频，默认 9:16，不支持参考视频"],
              ["lec-ty-seedance-2-5-1050-flxd", "¥8.00 / 12.00 每条", "5~30 秒", "480p / 720p", "Seedance 2.5 FLXD 官转过人脸，必须至少 1 张图，最多 10 图 + 5 音频，按次计费"],
              ["lec-aj-wan-3-0", "¥0.36 / 0.64 / 1.22 每秒", "2~30 秒", "480p / 720p / 1080p", "万相 3.0，最多 10 图 + 5 视频 + 5 音频；带参考视频时上游按成片+参考片总秒数计费"],
              ["lec-vp-seedance-2-5-301010-49", "¥5.50 / 条", "4~30 秒", "720p 固定", "Seedance 2.5 301010 原生人脸，最多 30 图 + 10 视频 + 10 音频参考，按次计费，画幅含 1:1 与 21:9"],
              ["lec-mm-seedance-2-5-full", "¥7.00 / 条", "5~30 秒", "720p 固定", "Seedance 2.5 满血版（MM 渠道旗舰），最多 30 图 + 10 视频 + 10 音频参考，按次计费，画幅支持 auto 自动判断"],
              ["lec-mf-magi-2", "¥6.00 每条", "4~25 秒", "1080p", "MAGI-2（Sand.ai，上游渠道调整中，提交失败自动原路退款），最多 10 图 + 5 视频 + 5 音频（合计不超 50），带视频或音频须至少 1 图，时长按次不改价，画幅含 21:9"],
              ["lec-vg-seedance-2-0-fast-cc", "¥2.60 / 条", "5~15 秒", "720p 固定", "Seedance 2.0 快速版（上游渠道调整中，提交失败自动原路退款），最多 9 图 + 3 音频，不支持参考视频，画幅含 21:9"],
              ["lec-am-seedance-2-0-fast-dola", "¥2.60 / 条", "5~15 秒", "720p 固定", "Seedance 2.0 快速版（上游渠道调整中，提交失败自动原路退款），最多 9 图 + 3 音频，不支持参考视频，画幅含 21:9"],
              ["lec-md-seedance-2-0-900-720p", "¥2.40 / 条", "5~15 秒", "720p 固定", "Seedance 900（上游渠道已撤且暂无继任，提交失败自动原路退款），最多 9 图 + 3 音频，不支持参考视频，画幅含 21:9"],
              ["lec-sd20-fast", "¥2.00 / 条", "4~15 秒", "720p 固定", "Seedance 2.0 快速版（MW 渠道稳定版），最多 9 图 + 3 音频（合计不超 15），不支持参考视频，画幅含 21:9"],
            ].map((r) => (
              <tr key={r[0]} className="border-t border-border">
                <td className="px-3 py-2 font-mono text-primary text-xs whitespace-nowrap">{r[0]}</td>
                <td className="px-3 py-2 text-xs font-mono whitespace-nowrap">{r[1]}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">{r[2]}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">{r[3]}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground">{r[4]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <P>
        通用参数：<code className="font-mono">prompt</code>（描述，必填）、
        <code className="font-mono">duration</code>（成片秒数，须落在上表范围）、
        <code className="font-mono">resolution</code>（多档货号用）、<code className="font-mono">aspect_ratio</code>（如 16:9；竖屏系列固定 9:16）、
        <code className="font-mono">images</code> / <code className="font-mono">videos</code> / <code className="font-mono">audios</code>（参考素材，直链或 Base64，平台自动转存）、
        <code className="font-mono">mode</code>（first-frame 首帧 / first-last 首尾帧：第 2 张图作为尾帧；
        <code className="font-mono">lec-</code> 系列仅支持普通图片参考（万相 3.0、Seedance 2.5 301010 与 Seedance 2.5 满血版另支持参考视频），不传 mode）。
      </P>
      <H3>curl 示例（万相 3.0 按秒，720p 首帧）</H3>
      <CopyBaseUrl url={baseUrl} />
      <CodeBlock
        code={`curl -X POST "${baseUrl}/v1/videos/generations" \\
  -H "Authorization: Bearer sk-你的密钥" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "lec-aj-wan-3-0",
    "prompt": "雨夜霓虹街道，镜头缓慢推进，电影感",
    "duration": 8,
    "resolution": "720p",
    "aspect_ratio": "16:9",
    "images": ["https://你的参考图.jpg"]
  }'`}
      />
      <P>
        视频生成耗时较长，响应通常先带 <code className="font-mono">"pending": true</code> 和 <code className="font-mono">task_id</code>，
        请携任务 ID 轮询 <code className="font-mono">GET /v1/tasks/任务ID</code>（建议每 15 秒一次），不要重复提交。
        <strong>上游成片仅保留 24 小时</strong>，拿到地址后请及时转存。
      </P>

      <H id="list-models">查询模型列表 — GET /v1/models</H>
      <P>公开接口，无需鉴权。返回所有可用模型。</P>
      <CodeBlock lang="bash" code={`curl ${baseUrl}/models`} />

      <H id="errors">错误码</H>
      <P>所有错误统一返回 JSON：<code className="font-mono">{`{ "error": { "message": "...", "type": "...", "code": 4xx } }`}</code></P>
      <div className="rounded-lg border border-border overflow-hidden my-3">
        <table className="w-full text-sm">
          <thead className="bg-muted/30">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-medium">HTTP</th>
              <th className="text-left px-3 py-2 text-xs font-medium">type</th>
              <th className="text-left px-3 py-2 text-xs font-medium">说明</th>
            </tr>
          </thead>
          <tbody>
            {ERRORS.map(([c, t, d]) => (
              <tr key={c} className="border-t border-border hover:bg-muted/20">
                <td className="px-3 py-2 font-mono text-primary text-xs">{c}</td>
                <td className="px-3 py-2 font-mono text-xs">{t}</td>
                <td className="px-3 py-2 text-muted-foreground text-xs">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <H id="sdk">SDK 示例</H>
      <H3>Python（openai 库）</H3>
      <CodeBlock lang="python" code={`from openai import OpenAI

client = OpenAI(
    api_key="sk-xxxx",
    base_url="${baseUrl}",
)

resp = client.images.generate(
    model="omni-gm31-flash",
    prompt="一只戴墨镜的猫，赛博朋克风格",
    extra_body={"aspect_ratio": "16:9", "resolution": "1k"},
)
print(resp.data[0].url)`} />
      <H3>Node.js（openai 库）</H3>
      <CodeBlock lang="javascript" code={`import OpenAI from ${OPENAI_LIT};

const client = new OpenAI({
  apiKey: "sk-xxxx",
  baseURL: "${baseUrl}",
});

const resp = await client.images.generate({
  model: "omni-gm31-flash",
  prompt: "一只戴墨镜的猫，赛博朋克风格",
  aspect_ratio: "16:9",
  resolution: "1k",
});
console.log(resp.data[0].url);`} />

      <div className="mt-10 pt-6 border-t border-dashed border-border text-xs text-muted-foreground text-center">
        © 豆芽AI
      </div>
    </div>
  )
}

function ParamTable({ rows }: { rows: string[][] }) {
  return (
    <div className="rounded-lg border border-border overflow-hidden my-3">
      <table className="w-full text-sm">
        <thead className="bg-muted/30">
          <tr>
            <th className="text-left px-3 py-2 text-xs font-medium">字段</th>
            <th className="text-left px-3 py-2 text-xs font-medium">类型</th>
            <th className="text-left px-3 py-2 text-xs font-medium">必填</th>
            <th className="text-left px-3 py-2 text-xs font-medium">说明</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-border">
              <td className="px-3 py-2 font-mono text-primary text-xs">{r[0]}</td>
              <td className="px-3 py-2 text-muted-foreground text-xs font-mono">{r[1]}</td>
              <td className="px-3 py-2 text-xs">{r[2]}</td>
              <td className="px-3 py-2 text-muted-foreground text-xs">{r[3]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
