// 与后端 pb_hooks/api_v1.pb.js & pb_hooks/llm_v1.pb.js 严格同步的
// Lec API 1.5× 分规格价目表、能力介绍与 API 参数规范

export type PriceSpecRow = {
  label: string
  price: number
  unit: string
  note?: string
}

export type LlmTierSpec = {
  tier: string
  condition: string
  inputPer1M: number
  outputPer1M: number
  cacheReadPer1M?: number
}

export type UpscaleMatrix = Record<string, Record<string, Record<string, number>>>

export type LecModelSpec = {
  id: string
  summary: string
  endpoint: string
  method: "POST"
  billingType: "token" | "call" | "second"
  /** 卡片上直接展示的精简分档胶囊 */
  pills?: { label: string; price: string }[]
  /** 详情页完整分规格价目表（视频/生图） */
  tiers?: PriceSpecRow[]
  /** LLM 长短上下文与缓存价目表 */
  llmTiers?: LlmTierSpec[]
  /** 火山视频超分 60 档矩阵：tier -> resolution -> fps -> 元/秒 */
  upscaleMatrix?: UpscaleMatrix
  /** 规格参数 */
  specs: {
    resolutions?: string[]
    aspectRatios?: string[]
    durations?: string
    refLimits?: string
    extraParams?: string
    billingNote?: string
  }
  /** 费用试算器默认参数 */
  calcDefaults?: {
    resolution?: string
    duration?: number
    hasVidRef?: boolean
  }
}

export const UPSCALE_60_MATRIX: UpscaleMatrix = {
  fast: {
    "720p": { "30": 0.0078, "60": 0.0156, "120": 0.0312 },
    "1080p": { "30": 0.0156, "60": 0.0312, "120": 0.06225 },
    "2k": { "30": 0.0312, "60": 0.06225, "120": 0.1245 },
    "4k": { "30": 0.06225, "60": 0.1245, "120": 0.249 },
  },
  standard: {
    "720p": { "30": 0.02715, "60": 0.0543, "120": 0.10845 },
    "1080p": { "30": 0.0543, "60": 0.10845, "120": 0.21675 },
    "2k": { "30": 0.10845, "60": 0.21675, "120": 0.43335 },
    "4k": { "30": 0.21675, "60": 0.43335, "120": 0.8667 },
    "6k": { "30": 0.43335, "60": 0.8667, "120": 1.7334 },
    "8k": { "30": 0.8667, "60": 1.7334, "120": 3.4668 },
  },
  professional: {
    "720p": { "30": 0.2397, "60": 0.47925, "120": 0.95835 },
    "1080p": { "30": 0.47925, "60": 0.95835, "120": 1.9167 },
    "2k": { "30": 0.95835, "60": 1.9167, "120": 3.8334 },
    "4k": { "30": 1.9167, "60": 3.8334, "120": 7.6668 },
    "6k": { "30": 3.8334, "60": 7.6668, "120": 15.33345 },
    "8k": { "30": 7.6668, "60": 15.33345, "120": 30.66675 },
  },
  generative: {
    "720p": { "30": 0.0834, "60": 0.1668, "120": 0.33345 },
    "1080p": { "30": 0.1668, "60": 0.33345, "120": 0.66675 },
    "2k": { "30": 0.33345, "60": 0.66675, "120": 1.33335 },
    "4k": { "30": 0.66675, "60": 1.33335, "120": 2.6667 },
  },
}

export const LEC_MODEL_SPECS: Record<string, LecModelSpec> = {
  // ==================== 大语言模型 (严格上游 1.5×，元/百万 Token) ====================
  "deepseek-v4.1-flash-kr": {
    id: "deepseek-v4.1-flash-kr",
    summary: "高性价比极速推理模型，适合批量脚本改写、分镜拆解与高频自动化工作流。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "输入", price: "¥0.12375/1M" },
      { label: "输出", price: "¥0.495/1M" },
    ],
    llmTiers: [
      { tier: "标准档", condition: "全上下文", inputPer1M: 0.12375, outputPer1M: 0.495, cacheReadPer1M: 0.002475 },
    ],
    specs: {
      extraParams: "OpenAI 兼容格式，支持流式输出 (stream: true) 与 JSON Mode",
      billingNote: "按实际输入/输出 Token 精确结算，命中缓存自动按缓存读单价计费。",
    },
  },
  "gpt-6.1-sol": {
    id: "gpt-6.1-sol",
    summary: "新一代 GPT 旗舰通用对话模型，支持超长上下文分档计费，适合复杂剧本与代码任务。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "≤272K", price: "¥0.528 / ¥2.64" },
      { label: ">272K", price: "¥1.056 / ¥5.28" },
    ],
    llmTiers: [
      { tier: "短上下文", condition: "输入 ≤ 272K Token", inputPer1M: 0.528, outputPer1M: 2.64, cacheReadPer1M: 0.0264 },
      { tier: "长上下文", condition: "输入 > 272K Token", inputPer1M: 1.056, outputPer1M: 5.28, cacheReadPer1M: 0.0528 },
    ],
    specs: {
      extraParams: "兼容 /v1/chat/completions 与 /v1/messages，支持多轮对话与函数调用",
      billingNote: "按输入长度自动识别 ≤272K / >272K 档位，按实际 Token 精确计费。",
    },
  },
  "gpt-6.3-astra-kr": {
    id: "gpt-6.3-astra-kr",
    summary: "GPT 6.3 Astra 多模态增强模型（KR 渠道），支持视觉理解与超长上下文。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "≤272K", price: "¥0.528 / ¥2.64" },
      { label: ">272K", price: "¥1.056 / ¥3.96" },
    ],
    llmTiers: [
      { tier: "短上下文", condition: "输入 ≤ 272K Token", inputPer1M: 0.528, outputPer1M: 2.64, cacheReadPer1M: 0.0264 },
      { tier: "长上下文", condition: "输入 > 272K Token", inputPer1M: 1.056, outputPer1M: 3.96, cacheReadPer1M: 0.0528 },
    ],
    specs: {
      extraParams: "支持图像视觉输入、流式输出与工具调用",
      billingNote: "严格按 ≤272K 与 >272K 分档精确计算 Token 费用。",
    },
  },
  "gemini-4-hydrogen": {
    id: "gemini-4-hydrogen",
    summary: "Gemini 4 轻量多模态模型，响应快、成本低，适合看图写提示词与日常长文本处理。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "输入", price: "¥1.11375/1M" },
      { label: "输出", price: "¥5.56875/1M" },
    ],
    llmTiers: [
      { tier: "标准档", condition: "全上下文", inputPer1M: 1.11375, outputPer1M: 5.56875, cacheReadPer1M: 0.0556875 },
    ],
    specs: {
      extraParams: "支持图文多模态输入、OpenAI 兼容接口",
      billingNote: "按实际 Token 精确计费，支持缓存读取优惠。",
    },
  },
  "gemini-4-neon": {
    id: "gemini-4-neon",
    summary: "Gemini 4 主力多模态模型，均衡推理与创意写作，适合 AI 漫剧分镜与长篇剧本创作。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "输入", price: "¥2.2275/1M" },
      { label: "输出", price: "¥11.1375/1M" },
    ],
    llmTiers: [
      { tier: "标准档", condition: "全上下文", inputPer1M: 2.2275, outputPer1M: 11.1375, cacheReadPer1M: 0.111375 },
    ],
    specs: {
      extraParams: "支持图像理解、超长上下文、流式响应",
      billingNote: "按实际 Token 精确计费，缓存命中享 0.05× 读价。",
    },
  },
  "gemini-4-carbon": {
    id: "gemini-4-carbon",
    summary: "Gemini 4 高阶深度推理旗舰模型，适合复杂逻辑编排与高质量长文审稿。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "输入", price: "¥2.97/1M" },
      { label: "输出", price: "¥14.85/1M" },
    ],
    llmTiers: [
      { tier: "标准档", condition: "全上下文", inputPer1M: 2.97, outputPer1M: 14.85, cacheReadPer1M: 0.1485 },
    ],
    specs: {
      extraParams: "支持多模态理解、深度推理与流式输出",
      billingNote: "按实际 Token 精确计费。",
    },
  },
  "claude-opus-5-5": {
    id: "claude-opus-5-5",
    summary: "Claude Opus 5.5 旗舰创作与编程模型，中文文风自然细腻，适合精品剧本与复杂架构。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "输入", price: "¥3.30/1M" },
      { label: "输出", price: "¥16.50/1M" },
    ],
    llmTiers: [
      { tier: "标准档", condition: "全上下文", inputPer1M: 3.3, outputPer1M: 16.5, cacheReadPer1M: 0.165 },
    ],
    specs: {
      extraParams: "同时支持 /v1/chat/completions（OpenAI）与 /v1/messages（Anthropic）",
      billingNote: "按实际输入/输出 Token 精确计费，缓存读 ¥0.165/百万 Token。",
    },
  },
  "claude-fable-5": {
    id: "claude-fable-5",
    summary: "Claude Fable 5 顶级叙事与超强推理模型，专为高难度长篇创作与深度分析打造。",
    endpoint: "/v1/chat/completions",
    method: "POST",
    billingType: "token",
    pills: [
      { label: "输入", price: "¥18.975/1M" },
      { label: "输出", price: "¥94.875/1M" },
    ],
    llmTiers: [
      { tier: "标准档", condition: "全上下文", inputPer1M: 18.975, outputPer1M: 94.875, cacheReadPer1M: 1.8975 },
    ],
    specs: {
      extraParams: "同时支持 /v1/chat/completions 与 /v1/messages，支持多模态视觉输入",
      billingNote: "按实际输入/输出 Token 精确计费，缓存读 ¥1.8975/百万 Token。",
    },
  },

  // ==================== 生图模型 (严格上游 1.5×) ====================
  "lec-ty-nano-banana-3": {
    id: "lec-ty-nano-banana-3",
    summary: "Nano Banana 3（TY 渠道）同步出图模型，支持最高 8K 超清分辨率与最多 14 张参考图。",
    endpoint: "/v1/images/generations",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "1K/2K", price: "¥0.15" },
      { label: "4K", price: "¥0.18" },
      { label: "8K", price: "¥0.45" },
    ],
    tiers: [
      { label: "1K（默认）", price: 0.15, unit: "张" },
      { label: "2K", price: 0.15, unit: "张" },
      { label: "4K", price: 0.18, unit: "张" },
      { label: "8K", price: 0.45, unit: "张" },
    ],
    specs: {
      resolutions: ["1K", "2K", "4K", "8K"],
      aspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
      refLimits: "最多 14 张参考图（images 数组，单张 ≤20MB）",
      billingNote: "按分辨率分档一口价计费，同步返回图片直链。",
    },
    calcDefaults: { resolution: "1K" },
  },
  "lec-mw-midjourney-8-2": {
    id: "lec-mw-midjourney-8-2",
    summary: "Midjourney 8.2（MW 直连）异步生图，支持风格参考 sref、角色参考 oref 与全套风格化参数。",
    endpoint: "/v1/images/generations",
    method: "POST",
    billingType: "call",
    pills: [{ label: "1K 固定", price: "¥0.30/张" }],
    tiers: [{ label: "1K PNG 单图直出", price: 0.3, unit: "张" }],
    specs: {
      resolutions: ["1K"],
      aspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4"],
      refLimits: "最多 5 张垫图（images + iw 0~3），支持 sref / sw / oref / ow / stylize / chaos / weird / seed",
      billingNote: "固定 1K 单图直出 ¥0.30/次。",
    },
    calcDefaults: { resolution: "1K" },
  },
  "lec-kr-image-2-6-flare": {
    id: "lec-kr-image-2-6-flare",
    summary: "Image 2.6 Flare（KR 直连）超高性价比生图，支持 2K/4K 同价及透明背景抠图输出。",
    endpoint: "/v1/images/generations",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "2K", price: "¥0.03" },
      { label: "4K", price: "¥0.03" },
    ],
    tiers: [
      { label: "2K（默认）", price: 0.03, unit: "张" },
      { label: "4K", price: 0.03, unit: "张" },
    ],
    specs: {
      resolutions: ["2K", "4K"],
      aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9"],
      refLimits: "最多 16 张参考图，支持 background: auto / transparent / opaque",
      billingNote: "2K 与 4K 均为 ¥0.03/张。",
    },
    calcDefaults: { resolution: "2K" },
  },

  // ==================== 视频超分模型 (全 60 档矩阵，严格上游 1.5×) ====================
  "lec-mf-video-upscale": {
    id: "lec-mf-video-upscale",
    summary: "火山视频超分全规格引擎（MF 渠道），支持 4 种算法档 × 6 种分辨率（720p~8K）× 3 种帧率（30/60/120fps）全 60 档精确按秒计费。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "second",
    pills: [
      { label: "极速720p/30", price: "¥0.0078/s" },
      { label: "极速1080p/30", price: "¥0.0156/s" },
      { label: "极速4K/30", price: "¥0.0623/s" },
    ],
    upscaleMatrix: UPSCALE_60_MATRIX,
    specs: {
      resolutions: ["720p", "1080p", "2k", "4k", "6k", "8k"],
      durations: "按源视频实际秒数计费（最长 3600 秒）",
      refLimits: "输入恰好 1 段源视频（videos 数组，≤128MB），不支持提示词与参考图",
      extraParams: "tier: fast / standard / professional / generative；fps: 30 / 60 / 120（6k/8k 仅支持 standard 与 professional）",
      billingNote: "严格按 算法档 × 分辨率 × 帧率 对应单价 × 视频秒数精确结算。",
    },
    calcDefaults: { resolution: "1080p", duration: 10 },
  },
  "lec-mf-ups-f30": {
    id: "lec-mf-ups-f30",
    summary: "火山视频超分 · 极速档 30fps 快捷货号，开箱即用 1080p/2K/4K 按秒计费。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "second",
    pills: [
      { label: "1080p", price: "¥0.0156/s" },
      { label: "2K", price: "¥0.0312/s" },
      { label: "4K", price: "¥0.0623/s" },
    ],
    tiers: [
      { label: "1080p · 极速 30fps", price: 0.0156, unit: "秒" },
      { label: "2K · 极速 30fps", price: 0.0312, unit: "秒" },
      { label: "4K · 极速 30fps", price: 0.06225, unit: "秒" },
    ],
    specs: {
      resolutions: ["1080p", "2k", "4k"],
      durations: "按源视频秒数计费",
      refLimits: "输入 1 段源视频（≤128MB）",
    },
    calcDefaults: { resolution: "1080p", duration: 10 },
  },
  "lec-mf-ups-f60": {
    id: "lec-mf-ups-f60",
    summary: "火山视频超分 · 极速档 60fps 快捷货号，支持补帧至 60fps + 1080p/2K/4K 超分。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "second",
    pills: [
      { label: "1080p", price: "¥0.0312/s" },
      { label: "2K", price: "¥0.0623/s" },
      { label: "4K", price: "¥0.1245/s" },
    ],
    tiers: [
      { label: "1080p · 极速 60fps", price: 0.0312, unit: "秒" },
      { label: "2K · 极速 60fps", price: 0.06225, unit: "秒" },
      { label: "4K · 极速 60fps", price: 0.1245, unit: "秒" },
    ],
    specs: {
      resolutions: ["1080p", "2k", "4k"],
      durations: "按源视频秒数计费",
      refLimits: "输入 1 段源视频（≤128MB）",
    },
    calcDefaults: { resolution: "1080p", duration: 10 },
  },
  "lec-mf-ups-s30": {
    id: "lec-mf-ups-s30",
    summary: "火山视频超分 · 标准画质档 30fps，细节修复与清晰度显著优于极速档。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "second",
    pills: [
      { label: "1080p", price: "¥0.0543/s" },
      { label: "2K", price: "¥0.1085/s" },
      { label: "4K", price: "¥0.2168/s" },
    ],
    tiers: [
      { label: "1080p · 标准 30fps", price: 0.0543, unit: "秒" },
      { label: "2K · 标准 30fps", price: 0.10845, unit: "秒" },
      { label: "4K · 标准 30fps", price: 0.21675, unit: "秒" },
    ],
    specs: {
      resolutions: ["1080p", "2k", "4k"],
      durations: "按源视频秒数计费",
      refLimits: "输入 1 段源视频（≤128MB）",
    },
    calcDefaults: { resolution: "1080p", duration: 10 },
  },
  "lec-mf-ups-s60": {
    id: "lec-mf-ups-s60",
    summary: "火山视频超分 · 标准画质档 60fps，高帧率丝滑流畅 + 精细画质重建。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "second",
    pills: [
      { label: "1080p", price: "¥0.1085/s" },
      { label: "2K", price: "¥0.2168/s" },
      { label: "4K", price: "¥0.4334/s" },
    ],
    tiers: [
      { label: "1080p · 标准 60fps", price: 0.10845, unit: "秒" },
      { label: "2K · 标准 60fps", price: 0.21675, unit: "秒" },
      { label: "4K · 标准 60fps", price: 0.43335, unit: "秒" },
    ],
    specs: {
      resolutions: ["1080p", "2k", "4k"],
      durations: "按源视频秒数计费",
      refLimits: "输入 1 段源视频（≤128MB）",
    },
    calcDefaults: { resolution: "1080p", duration: 10 },
  },

  // ==================== 视频生成模型 (严格对齐 480p / 720p / 1080p × 1.5) ====================
  "lec-vidu-q4": {
    id: "lec-vidu-q4",
    summary: "Vidu Q4 错峰特惠版（MW 渠道），支持 480p/720p/1080p 三档按条一口价，性价比极高。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "480p", price: "¥0.90" },
      { label: "720p", price: "¥1.05" },
      { label: "1080p", price: "¥1.20" },
    ],
    tiers: [
      { label: "480p", price: 0.9, unit: "条" },
      { label: "720p（默认）", price: 1.05, unit: "条" },
      { label: "1080p", price: 1.2, unit: "条" },
    ],
    specs: {
      resolutions: ["480p", "720p", "1080p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "2 ~ 16 秒（按条一口价，不随秒数加价）",
      refLimits: "必带 1~10 张参考图，最多 3 段音频，不支持参考视频",
      billingNote: "错峰队列，平均排队较长但单价最低。",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-mw-vidu-q4": {
    id: "lec-mw-vidu-q4",
    summary: "Vidu Q4 标准版（MW 渠道），720p/1080p 双档快速出片，支持最多 15 张参考图 + 3 段音频。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "720p", price: "¥1.05" },
      { label: "1080p", price: "¥1.50" },
    ],
    tiers: [
      { label: "720p（默认）", price: 1.05, unit: "条" },
      { label: "1080p", price: 1.5, unit: "条" },
    ],
    specs: {
      resolutions: ["720p", "1080p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "4 ~ 10 秒（按条一口价）",
      refLimits: "最多 15 图 + 3 音频（合计 ≤18），不支持参考视频",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-minimax-h3-768p": {
    id: "lec-minimax-h3-768p",
    summary: "MiniMax H3 特惠按秒版（768p），1~15 秒灵活计费，适合短镜头高频抽卡。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "second",
    pills: [{ label: "768p", price: "¥0.09/秒" }],
    tiers: [{ label: "768p", price: 0.09, unit: "秒" }],
    specs: {
      resolutions: ["768p"],
      aspectRatios: ["16:9", "9:16"],
      durations: "1 ~ 15 秒（按秒计费，默认 5 秒）",
      refLimits: "最多 9 图 + 3 音频，不支持参考视频",
    },
    calcDefaults: { resolution: "768p", duration: 5 },
  },
  "lec-aj-wan-3-0": {
    id: "lec-aj-wan-3-0",
    summary: "万相 3.0（AJ 渠道）按秒多模态视频模型，支持 480p/720p/1080p 与图/音/视频全参考。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "second",
    pills: [
      { label: "480p", price: "¥0.27/s" },
      { label: "720p", price: "¥0.48/s" },
      { label: "1080p", price: "¥0.915/s" },
    ],
    tiers: [
      { label: "480p", price: 0.27, unit: "秒" },
      { label: "720p（默认）", price: 0.48, unit: "秒" },
      { label: "1080p", price: 0.915, unit: "秒" },
    ],
    specs: {
      resolutions: ["480p", "720p", "1080p"],
      aspectRatios: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
      durations: "2 ~ 30 秒（按秒计费）",
      refLimits: "最多 10 图 + 5 视频 + 5 音频，支持首尾帧",
    },
    calcDefaults: { resolution: "720p", duration: 5 },
  },
  "lec-ty-seedance-2-5-1050-flxd": {
    id: "lec-ty-seedance-2-5-1050-flxd",
    summary: "QN 2.5 FLXD 原生过人脸视频（TY 渠道），支持 480p/720p 两档 5~30 秒按条一口价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "480p", price: "¥6.00" },
      { label: "720p", price: "¥9.00" },
    ],
    tiers: [
      { label: "480p（默认）", price: 6.0, unit: "条" },
      { label: "720p", price: 9.0, unit: "条" },
    ],
    specs: {
      resolutions: ["480p", "720p"],
      aspectRatios: ["16:9", "9:16"],
      durations: "5 ~ 30 秒（按条一口价）",
      refLimits: "必带 1~10 图 + 最多 5 音频，原生支持真人人脸参考",
    },
    calcDefaults: { resolution: "480p" },
  },
  "lec-vp-seedance-2-5-301010-49": {
    id: "lec-vp-seedance-2-5-301010-49",
    summary: "QN 2.5 视频（HC 渠道），固定 720p 5~30 秒按条一口价，支持 30 图 + 10 音 + 10 视频超大参考容量。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "720p", price: "¥5.25/条" }],
    tiers: [{ label: "720p", price: 5.25, unit: "条" }],
    specs: {
      resolutions: ["720p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
      durations: "5 ~ 30 秒（按条一口价，不限参考视频加价）",
      refLimits: "最多 30 图 + 10 视频 + 10 音频（合计 ≤50）",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-mm-seedance-2-5-full": {
    id: "lec-mm-seedance-2-5-full",
    summary: "QN 2.5 满血旗舰版（MM 渠道），固定 720p 5~30 秒按条一口价，多镜头叙事表现极佳。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "720p", price: "¥6.75/条" }],
    tiers: [{ label: "720p", price: 6.75, unit: "条" }],
    specs: {
      resolutions: ["720p"],
      aspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "5 ~ 30 秒（按条一口价）",
      refLimits: "最多 30 图 + 10 视频 + 10 音频（合计 ≤50）",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-jw-qn-2-5-full": {
    id: "lec-jw-qn-2-5-full",
    summary: "QN 2.5 满血版（JW 渠道），支持 720p / 1080p 双档 5~30 秒按条一口价，参考视频不加价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "720p", price: "¥6.00" },
      { label: "1080p", price: "¥8.25" },
    ],
    tiers: [
      { label: "720p（默认）", price: 6.0, unit: "条" },
      { label: "1080p", price: 8.25, unit: "条" },
    ],
    specs: {
      resolutions: ["720p", "1080p"],
      aspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "5 ~ 30 秒（按条一口价）",
      refLimits: "最多 30 图 + 10 视频 + 10 音频（合计 ≤50）",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-ld-qn-2-5": {
    id: "lec-ld-qn-2-5",
    summary: "QN 2.5 Flash（LD 渠道），固定 720p 4~30 秒按条一口价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "720p", price: "¥5.25/条" }],
    tiers: [{ label: "720p", price: 5.25, unit: "条" }],
    specs: {
      resolutions: ["720p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
      durations: "4 ~ 30 秒（按条一口价）",
      refLimits: "最多 10 图 + 5 音频，不支持参考视频",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-jw-qn-2-0-fast": {
    id: "lec-jw-qn-2-0-fast",
    summary: "QN 2.0 Fast（JW 渠道），720p 4~15 秒高速出片，按条一口价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "720p", price: "¥1.50/条" }],
    tiers: [{ label: "720p", price: 1.5, unit: "条" }],
    specs: {
      resolutions: ["720p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "auto"],
      durations: "4 ~ 15 秒（按条一口价）",
      refLimits: "最多 9 图，不支持音视频参考",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-vw-qn-2-0-fast": {
    id: "lec-vw-qn-2-0-fast",
    summary: "QN 2.0 Fast（VW 渠道），720p 固定 15 秒超值一口价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "720p·15s", price: "¥1.35/条" }],
    tiers: [{ label: "720p（固定 15 秒）", price: 1.35, unit: "条" }],
    specs: {
      resolutions: ["720p"],
      aspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "固定 15 秒",
      refLimits: "必带 1~9 张参考图，不支持音视频参考",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-rs-qn-2-0-fast": {
    id: "lec-rs-qn-2-0-fast",
    summary: "QN 2.0 Fast（RS 渠道），720p 5/10/15 秒按条一口价，原生支持人脸参考。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "720p·过人脸", price: "¥1.50/条" }],
    tiers: [{ label: "720p", price: 1.5, unit: "条" }],
    specs: {
      resolutions: ["720p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
      durations: "5 / 10 / 15 秒",
      refLimits: "最多 9 图（支持真人人脸），不支持音视频参考",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-md-seedance-2-0-900-720p": {
    id: "lec-md-seedance-2-0-900-720p",
    summary: "QN 2.0 900（MD 渠道），720p 5/10/15 秒超低价一口价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "720p", price: "¥1.35/条" }],
    tiers: [{ label: "720p", price: 1.35, unit: "条" }],
    specs: {
      resolutions: ["720p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
      durations: "5 / 10 / 15 秒",
      refLimits: "最多 9 图，不支持音视频参考",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-mvd-happywan": {
    id: "lec-mvd-happywan",
    summary: "HappyWan Prime（MVD 渠道），支持 480p/720p/1080p 最长 45 秒长镜头，最多 70 个多模态参考素材。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "480p", price: "¥5.25" },
      { label: "720p", price: "¥6.00" },
      { label: "1080p", price: "¥8.40" },
    ],
    tiers: [
      { label: "480p", price: 5.25, unit: "条" },
      { label: "720p（默认）", price: 6.0, unit: "条" },
      { label: "1080p", price: 8.4, unit: "条" },
    ],
    specs: {
      resolutions: ["480p", "720p", "1080p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "2 ~ 45 秒（按条一口价，参考视频不加价）",
      refLimits: "最多 50 图 + 10 视频 + 10 音频（合计 ≤70）",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-mf-magi-2": {
    id: "lec-mf-magi-2",
    summary: "MAGI-2（MVD 渠道），原生 1080p 电影宽银幕 21:9 视频生成，4~25 秒按条一口价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [{ label: "1080p", price: "¥5.25/条" }],
    tiers: [{ label: "1080p", price: 5.25, unit: "条" }],
    specs: {
      resolutions: ["1080p"],
      aspectRatios: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
      durations: "4 ~ 25 秒（按条一口价）",
      refLimits: "最多 10 图 + 5 视频 + 5 音频（带音视频需至少 1 张参考图）",
    },
    calcDefaults: { resolution: "1080p" },
  },
  "lec-mw-happywan": {
    id: "lec-mw-happywan",
    summary: "HappyWan（MW 渠道），480p/720p 双档同价 ¥3.30/条，适合纯图参考批量出片。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "480p", price: "¥3.30" },
      { label: "720p", price: "¥3.30" },
    ],
    tiers: [
      { label: "480p（2~40秒）", price: 3.3, unit: "条" },
      { label: "720p（2~20秒）", price: 3.3, unit: "条" },
    ],
    specs: {
      resolutions: ["480p", "720p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "480p 支持 2~40 秒；720p 支持 2~20 秒",
      refLimits: "最多 50 张参考图，不支持音视频参考",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-am-happywan-hh": {
    id: "lec-am-happywan-hh",
    summary: "HappyWan HH 特惠版（AM 渠道），区分「纯图/文」与「含参考视频」两套精确价位，最长 45 秒。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "480p", price: "¥4.50" },
      { label: "720p", price: "¥8.25" },
      { label: "含视频参考", price: "¥9 / ¥13.5" },
    ],
    tiers: [
      { label: "480p（无参考视频）", price: 4.5, unit: "条" },
      { label: "480p（含参考视频）", price: 9.0, unit: "条", note: "携带 videos 时生效" },
      { label: "720p（无参考视频）", price: 8.25, unit: "条" },
      { label: "720p（含参考视频）", price: 13.5, unit: "条", note: "携带 videos 时生效" },
    ],
    specs: {
      resolutions: ["480p", "720p"],
      aspectRatios: ["16:9", "9:16", "3:4", "4:3", "1:1", "21:9"],
      durations: "4 ~ 45 秒（按条一口价）",
      refLimits: "最多 50 图 + 10 视频 + 10 音频（合计 ≤70）",
      billingNote: "后端自动识别请求是否携带参考视频，按对应档位精确计费。",
    },
    calcDefaults: { resolution: "480p", hasVidRef: false },
  },
  "lec-mf-happywan": {
    id: "lec-mf-happywan",
    summary: "HappyWan AZ（MF 渠道），480p/720p/1080p 三档 5~45 秒一口价，携带参考视频不额外加价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "480p", price: "¥5.70" },
      { label: "720p", price: "¥6.75" },
      { label: "1080p", price: "¥9.75" },
    ],
    tiers: [
      { label: "480p", price: 5.7, unit: "条" },
      { label: "720p（默认）", price: 6.75, unit: "条" },
      { label: "1080p", price: 9.75, unit: "条" },
    ],
    specs: {
      resolutions: ["480p", "720p", "1080p"],
      aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      durations: "5 ~ 45 秒（按条一口价）",
      refLimits: "最多 50 图 + 10 视频 + 10 音频（合计 ≤50）",
    },
    calcDefaults: { resolution: "720p" },
  },
  "lec-haya-happywan-4-5-prime": {
    id: "lec-haya-happywan-4-5-prime",
    summary: "HappyWan 4.5 Prime（HAYA 渠道），480p/720p/1080p 超值旗舰三档，2~45 秒参考视频不加价。",
    endpoint: "/v1/videos",
    method: "POST",
    billingType: "call",
    pills: [
      { label: "480p", price: "¥4.50" },
      { label: "720p", price: "¥5.25" },
      { label: "1080p", price: "¥6.00" },
    ],
    tiers: [
      { label: "480p", price: 4.5, unit: "条" },
      { label: "720p（默认）", price: 5.25, unit: "条" },
      { label: "1080p", price: 6.0, unit: "条" },
    ],
    specs: {
      resolutions: ["480p", "720p", "1080p"],
      aspectRatios: ["16:9", "9:16", "1:1", "21:9", "4:3", "3:4", "adaptive"],
      durations: "2 ~ 45 秒（按条一口价）",
      refLimits: "最多 50 图 + 10 视频 + 10 音频（合计 ≤70），提示词 ≤25000 字",
    },
    calcDefaults: { resolution: "720p" },
  },
}

export function getLecModelSpec(modelId: string): LecModelSpec | undefined {
  return LEC_MODEL_SPECS[modelId]
}
