import { useCallback, useEffect, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { douyaLogin, douyaRegister, fetchLoginCaptcha } from "@/lib/douyaAuth"
import { ensureScopedTokenSilent, isPreviewGatewayHost, redirectToRhLogin } from "@/lib/rhLogin"
import { toast } from "sonner"

type Mode = "login" | "register"

export function DouyaAuthDialog({ open, onOpenChange, onSuccess }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSuccess?: () => void
}) {
  const [mode, setMode] = useState<Mode>("login")
  const [loading, setLoading] = useState(false)
  const [account, setAccount] = useState("")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [capAns, setCapAns] = useState("")
  const [capToken, setCapToken] = useState("")
  const [capSvg, setCapSvg] = useState("")

  const refreshCaptcha = useCallback(async () => {
    try {
      const c = await fetchLoginCaptcha()
      setCapToken(c.token)
      setCapSvg(c.svg)
    } catch {
      setCapToken("")
      setCapSvg("")
    }
  }, [])

  // 弹窗打开或切换页签时准备一张新验证码（登录与注册共用）
  useEffect(() => {
    if (open) void refreshCaptcha()
  }, [open, mode, refreshCaptcha])

  function reset() {
    setAccount(""); setUsername(""); setEmail(""); setPassword(""); setLoading(false)
    setCapAns(""); setCapToken(""); setCapSvg("")
  }

  async function submit() {
    setLoading(true)
    const cap = { token: capToken, svg: capSvg, answer: capAns }
    try {
      if (mode === "login") {
        await douyaLogin(account.trim(), password, cap)
        toast.success("登录成功")
      } else {
        await douyaRegister(username.trim(), email.trim(), password, cap)
        toast.success("注册成功")
      }
      onOpenChange(false)
      onSuccess?.()
    } catch (e) {
      const raw = (e as Error).message || "登录失败"
      // 仅在 vibex 预览/发布域且确实因缺平台访问凭证被网关拦截时，
      // 才静默换取一次平台凭证后重试；仍失败才引导平台登录。
      // 自有域名 / 本地环境不需要 RunningHub 登录，不能一上来就拦截。
      const isGatewayCredError = /访问凭证|TOKEN_MISS|TOKEN_INVALID|TOKEN_MISSION|令牌|通道暂时不可用/i.test(raw)
      if (isGatewayCredError && isPreviewGatewayHost()) {
        try {
          await ensureScopedTokenSilent()
        } catch {}
        try {
          if (mode === "login") {
            await douyaLogin(account.trim(), password, cap)
          } else {
            await douyaRegister(username.trim(), email.trim(), password, cap)
          }
          toast.success(mode === "login" ? "登录成功" : "注册成功")
          onOpenChange(false)
          onSuccess?.()
          return
        } catch (e2) {
          const msg2 = (e2 as Error).message || raw
          toast.error(msg2)
          // 重试同样消耗了验证码，失败后必须换一张重填
          setCapAns(""); void refreshCaptcha()
          if (/访问凭证|TOKEN|令牌|通道|凭证/i.test(msg2)) {
            try { redirectToRhLogin() } catch {}
          }
          return
        }
      }
      toast.error(raw)
      // 验证码一次性有效：任何失败都换一张，避免拿旧码重试反复报错
      setCapAns(""); void refreshCaptcha()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v) }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md bg-background">
        <DialogHeader>
          <DialogTitle className="font-bold text-lg">{mode === "login" ? "登录豆芽AI账号" : "注册豆芽AI账号"}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            使用豆芽平台独立账号登录，不再依赖 RunningHub 账号。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          {mode === "register" && (
            <div className="space-y-1.5">
              <Label>用户名</Label>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="3位以上" />
            </div>
          )}
          {mode === "register" ? (
            <div className="space-y-1.5">
              <Label>邮箱</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>邮箱 / 用户名</Label>
              <Input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="邮箱或用户名" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>密码</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少6位" />
          </div>
          <div className="space-y-1.5">
              <Label>图形验证码</Label>
              <div className="flex items-center gap-2">
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  value={capAns}
                  onChange={(e) => setCapAns(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="4 位数字"
                  className="flex-1"
                />
                <button
                  type="button"
                  onClick={() => { setCapAns(""); void refreshCaptcha() }}
                  title="看不清？点击换一张"
                  className="h-10 shrink-0 rounded-md border border-border overflow-hidden bg-secondary/40 cursor-pointer"
                >
                  {capSvg ? (
                    <img
                      src={`data:image/svg+xml;utf8,${encodeURIComponent(capSvg)}`}
                      alt="图形验证码，点击刷新"
                      className="h-full w-auto"
                      draggable={false}
                    />
                  ) : (
                    <span className="px-3 text-xs text-muted-foreground">点击获取</span>
                  )}
                </button>
              </div>
          </div>
          <Button
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground"
            disabled={loading || capAns.length !== 4 || !capToken}
            onClick={submit}
          >
            {loading ? "处理中..." : mode === "login" ? "登录" : "注册并登录"}
          </Button>
          <button
            type="button"
            className="w-full text-sm text-primary hover:underline"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? "没有账号？立即注册" : "已有账号？去登录"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
