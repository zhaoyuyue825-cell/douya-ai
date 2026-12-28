import { useEffect, useMemo, useState } from "react"
import { fetchPublicModels, type ModelInfo } from "@/lib/api"
import { getDouyaToken, douyaMe } from "@/lib/douyaAuth"
import { resolveSubKind, isFeaturedModel, type ModelTopTab } from "@/lib/modelCategory"
import type { ImageSubValue, VideoSubValue } from "@/components/models/ModelSubTabs"

export type { ModelTopTab }

export function useModels() {
  const [models, setModels] = useState<ModelInfo[]>([])
  const [activeTab, setActiveTab] = useState<ModelTopTab>("all")
  const [imageSub, setImageSub] = useState<ImageSubValue>("all")
  const [videoSub, setVideoSub] = useState<VideoSubValue>("all")
  // 视频按计费方式筛选：all=全部 / second=按秒 / call=按条（一口价）
  const [videoBilling, setVideoBilling] = useState<"all" | "second" | "call">("all")
  const [loading, setLoading] = useState(true)
  // 只要本地有 token 就认为"已登录"，后续静默校验；校验失败不清 session
  const [loggedIn, setLoggedIn] = useState<boolean>(!!getDouyaToken())
  const [toast, setToast] = useState<string>("")

  useEffect(() => {
    let alive = true
    fetchPublicModels()
      .then((m) => { if (alive) setModels(m.filter(isFeaturedModel)) })
      .catch(() => { if (alive) setModels([]) })
      .finally(() => { if (alive) setLoading(false) })
  }, [])

  // 仅在首次挂载时静默刷新一次用户信息，不触发退出
  useEffect(() => {
    const token = getDouyaToken()
    if (!token) {
      setLoggedIn(false)
      return
    }
    setLoggedIn(true)
    douyaMe().then((u) => { if (u) setLoggedIn(true) }).catch(() => {})
  }, [])

  const filtered = useMemo(() => {
    // 先补全每个模型的子类（后端已给则直接用）
    return models.filter((m) => {
      if (activeTab === "all") return true
      if (m.kind !== activeTab) return false
      const sub = resolveSubKind(m)
      if (activeTab === "image" && imageSub !== "all") return sub === imageSub
      if (activeTab === "video") {
        if (videoSub !== "all" && sub !== videoSub) return false
        if (videoBilling !== "all" && String(m.billing?.unit || "") !== videoBilling) return false
      }
      return true
    })
  }, [models, activeTab, imageSub, videoSub, videoBilling])

  // 各大类计数（顶部标签上的数字）
  const counts = useMemo(() => {
    const c = { all: models.length, text: 0, image: 0, video: 0 }
    for (const m of models) {
      if (m.kind === "text") c.text++
      else if (m.kind === "image") c.image++
      else if (m.kind === "video") c.video++
    }
    return c
  }, [models])

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text).then(
      () => { setToast(label + "已复制"); setTimeout(() => setToast(""), 1800) },
      () => { setToast("复制失败"); setTimeout(() => setToast(""), 1800) }
    )
  }

  // 登录弹窗成功后调用：立即把状态切到已登录
  function refreshLogin() {
    setLoggedIn(!!getDouyaToken())
  }

  // 切换顶层大类时把子类筛选重置为「全部」
  function changeTab(v: ModelTopTab) {
    setActiveTab(v)
    setImageSub("all")
    setVideoSub("all")
    setVideoBilling("all")
  }

  return {
    models, filtered, loading, activeTab, setActiveTab: changeTab,
    imageSub, setImageSub, videoSub, setVideoSub,
    videoBilling, setVideoBilling,
    counts,
    loggedIn, toast, copy,
    cn: {}, price: {},
    refreshLogin,
  }
}
