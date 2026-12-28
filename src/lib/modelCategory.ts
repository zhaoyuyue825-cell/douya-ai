import type { ModelInfo, ModelKind, ModelSubKind } from "./api"

export type { ModelSubKind }

// 顶层大类
export type ModelTopTab = "all" | ModelKind

// 生图子类
export type ImageSub = "text2img" | "img2img" | "image-any" | "erchun"
// 视频子类
export type VideoSub = "text2video" | "image2video" | "video-multimodal" | "erchun"

export const TOP_TABS: { key: ModelTopTab; label: string }[] = [
  { key: "all", label: "全部模型" },
  { key: "image", label: "生图模型" },
  { key: "video", label: "视频模型" },
  { key: "text", label: "语言模型" },
]

export const IMAGE_SUBS: { key: ImageSub; label: string }[] = [
  { key: "text2img", label: "文生图" },
  { key: "img2img", label: "图生图" },
  { key: "image-any", label: "全能生图" },
  { key: "erchun", label: "二春通道" },
]

export const VIDEO_SUBS: { key: VideoSub; label: string }[] = [
  { key: "text2video", label: "文生视频" },
  { key: "image2video", label: "图生视频" },
  { key: "video-multimodal", label: "多模态生视频" },
  { key: "erchun", label: "二春通道" },
]

// 后端已给 sub_kind 就直接用；否则按 slug 兜底推断（兼容旧响应）
export function resolveSubKind(m: ModelInfo): ModelSubKind {
  if (m.sub_kind) return m.sub_kind
  const s = m.id.toLowerCase()
  if (m.kind === "text") return "chat"
  if (m.kind === "image") {
    if (s.includes("text-to-image")) return "text2img"
    if (s.includes("image-to-image") || s.includes("image-edit") || s.includes("-edit-") || s.includes("edit-channel") || s.includes("upscale")) return "img2img"
    return "image-any"
  }
  if (m.kind === "video") {
    if (
      s.includes("reference-to-video") || s.includes("video-to-video") ||
      s.includes("start-end-to-video") || s.includes("video-extend") ||
      s.includes("subtitle") || s.includes("frame") || s.includes("超分") ||
      s.includes("enhance") || s.includes("continue") || s.includes("transition") || s.includes("extend")
    ) return "video-multimodal"
    if (s.includes("image-to-video")) return "image2video"
    if (s.includes("text-to-video")) return "text2video"
    return "video-multimodal"
  }
  return ""
}

// 2026-11-25 站长拍板：网站模型目录保留三大平台的站点共享渠道——
// omni-（YF 平台）、lec-（lecapi 平台），以及 1a2 聚合平台文本货号 dsx-
// （DeepSeek V4.1 Flash，同日补回）。后端 /v1/models 已只下发这些前缀，
// 这里按同一口径兜底过滤，防止缓存/后台误上架混进首页。
// 2026-11-26 站长要求接回 1a2 生图专属渠道双货号 ag-gtimg26-sunburst / ag-gtimg26-flare
//（11-25 整理时曾一并下线），目录前缀口径随之补上 ag-。
// 二春通道（erchun- 开头）维持原规则：图/视频按上游同步状态全部展示。
// （旧的按货号逐一白名单已废弃删除；历史货号名仍保留在用量记录的展示映射里。）
export function isFeaturedModel(m: { id: string; kind?: string }): boolean {
  if (/^erchun-/i.test(m.id)) return m.kind === "image" || m.kind === "video"
  if (m.kind === "text") return true
  return /^(omni|lec|dsx|ag)-/i.test(m.id)
}

// 大类中文名（卡片角标用）
export function kindLabel(kind: ModelKind): string {
  if (kind === "text") return "语言"
  if (kind === "video") return "视频"
  return "图像"
}

// 子类中文名（卡片角标用）
export function subKindLabel(sub: ModelSubKind): string {
  switch (sub) {
    case "chat": return "对话"
    case "text2img": return "文生图"
    case "img2img": return "图生图"
    case "image-any": return "全能生图"
    case "text2video": return "文生视频"
    case "image2video": return "图生视频"
    case "video-multimodal": return "多模态生视频"
    default: return ""
  }
}
