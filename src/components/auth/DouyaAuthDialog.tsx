import { useCallback, useEffect, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SlideCaptcha } from "@/components/auth/SlideCaptcha"
import { douyaLogin, douyaRegister, fetchLoginCaptcha } from "@/lib/douyaAuth"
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
  const [capToken, setCapToken] = useState("")
  const [capSvg, setCapSvg] = useState("")
  const [capSlideCode, setCapSlideCode] = useState("")
  const [slideVerified, setSlideVerified] = useState(false)

  const refreshCaptcha = useCallback(async () => {
    setSlideVerified(false)
    try {
      const c = await fetchLoginCaptcha()
      setCapToken(c.token)
      setCapSvg(c.svg)
      setCapSlideCode(c.slide_code || "")
    } catch {
      setCapToken("")
      setCapSvg("")
      setCapSlideCode("")
    }
  }, [])

  useEffect(() => {
    if (open) void refreshCaptcha()
  }, [open, mode, refreshCaptcha])

  function reset() {
    setAccount("")
    setUsername("")
    setEmail("")
    setPassword("")
    setLoading(false)
    setCapToken("")
    setCapSvg("")
    setCapSlideCode("")
    setSlideVerified(false)
  }

  async function submit() {
    if (!slideVerified || !capToken || !capSlideCode) {
      toast.error("请先向右拖动滑块完成安全验证")
      return
    }
    setLoading(true)
    const cap = { token: capToken, svg: capSvg, answer: capSlideCode }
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
      toast.error((e as Error).message || "操作失败")
      void refreshCaptcha()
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
            登录或注册您的豆芽AI账号，使用模型 API 与控制台服务。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3.5 py-2">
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
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少6位"
              onKeyDown={(e) => { if (e.key === "Enter" && slideVerified) void submit() }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>安全验证</Label>
            <SlideCaptcha
              verified={slideVerified}
              disabled={!capToken || !capSlideCode}
              onVerify={() => setSlideVerified(true)}
              onReset={() => void refreshCaptcha()}
            />
          </div>
          <Button
            className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
            disabled={loading || !slideVerified || !capToken}
            onClick={() => void submit()}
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
