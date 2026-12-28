import { useEffect, useState } from "react"

/**
 * 手机优先：
 * - 首屏默认 false（移动布局），避免任何媒体查询/虚拟视口误判成桌面
 * - 仅当「非移动 UA」且「宽度 ≥ 1280」时才切桌面
 * - 微信/QQ/支付宝/手机浏览器永远 false
 */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(false)

  useEffect(() => {
    const update = () => setIsDesktop(checkDesktop())
    update()
    window.addEventListener("resize", update)
    window.addEventListener("orientationchange", update)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("orientationchange", update)
    }
  }, [])

  return isDesktop
}

function checkDesktop(): boolean {
  try {
    const ua = navigator.userAgent || ""
    if (/Mobi|Android|iPhone|iPad|iPod|Windows Phone|MicroMessenger|QQ\/|AlipayClient|XiaoMi\/|OPPO|Vivo|HarmonyOS|Mobile/i.test(ua)) {
      return false
    }
    if ((navigator as any).maxTouchPoints > 1 && window.innerWidth < 1280) {
      return false
    }
    return window.innerWidth >= 1280
  } catch {
    return false
  }
}
