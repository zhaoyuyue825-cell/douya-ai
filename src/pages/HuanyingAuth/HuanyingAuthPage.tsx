import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { Sprout, ShieldCheck, CheckCircle2, LogOut, ArrowRight } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SlideCaptcha } from "@/components/auth/SlideCaptcha"
import { createKey } from "@/lib/api"
import {
  clearDouyaSession,
  douyaLogin,
  douyaMe,
  douyaRegister,
  fetchLoginCaptcha,
  getDouyaToken,
  getDouyaUser,
  type DouyaUser,
} from "@/lib/douyaAuth"
import { Toaster, toast } from "sonner"

export default function HuanyingAuthPage() {
  const [params] = useSearchParams()
  const callbackOrigin = useMemo(() => {
    const raw = (params.get("callback") || "").trim()
    try {
      return raw ? new URL(raw).origin : "*"
    } catch {
      return "*"
    }
  }, [params])

  const [user, setUser] = useState<DouyaUser | null>(() => getDouyaUser())
  const [checking, setChecking] = useState(true)
  const [mode, setMode] = useState<"login" | "register">("login")
  const [account, setAccount] = useState("")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [authorized, setAuthorized] = useState(false)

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
    let alive = true
    douyaMe()
      .then((u) => {
        if (alive) setUser(u)
      })
      .finally(() => {
        if (alive) setChecking(false)
      })
    void refreshCaptcha()
    return () => {
      alive = false
    }
  }, [refreshCaptcha])

  const sendAuthToOpener = useCallback(
    async (authedUser: DouyaUser) => {
      const token = getDouyaToken()
      if (!token) {
        toast.error("登录状态异常，请重新登录")
        return
      }
      // 自动为当前豆芽用户签发一枚不限额全模型令牌，让焕影免手动配置 Key、有余额即可调用公用渠道
      let issuedApiKey = ""
      try {
        const res = await createKey({
          display_name: "焕影客户端自动令牌",
          total_quota: 0,
          group: "all",
        })
        if (res?.api_key) issuedApiKey = String(res.api_key)
      } catch {
        // 令牌创建失败时不阻塞认证回传
      }
      const payload = {
        type: "DOUYA_HUANYING_AUTH",
        token,
        api_key: issuedApiKey,
        user: {
          id: authedUser.id,
          username: authedUser.username,
          email: authedUser.email,
          balance: authedUser.balance,
          membership_tier: authedUser.membership_tier,
          membership_tier_name: authedUser.membership_tier_name,
          membership_expires_at: authedUser.membership_expires_at,
          membership_active: authedUser.membership_active,
          concurrency_limit: authedUser.concurrency_limit,
        },
        base_url: `${window.location.origin}/__pb`,
      }

      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(payload, callbackOrigin)
        setAuthorized(true)
        toast.success("认证成功，正在返回焕影...")
        setTimeout(() => {
          try {
            window.close()
          } catch {}
        }, 700)
      } else {
        setAuthorized(true)
        toast.success("豆芽AI账号已认证！请返回焕影窗口继续使用")
      }
    },
    [callbackOrigin],
  )

  async function handleSubmit() {
    if (!slideVerified || !capToken || !capSlideCode) {
      toast.error("请先向右拖动滑块完成安全验证")
      return
    }
    setLoading(true)
    const cap = { token: capToken, svg: capSvg, answer: capSlideCode }
    try {
      const authed =
        mode === "login"
          ? await douyaLogin(account.trim(), password, cap)
          : await douyaRegister(username.trim(), email.trim(), password, cap)
      setUser(authed)
      await sendAuthToOpener(authed)
    } catch (e) {
      toast.error((e as Error).message || "认证失败")
      void refreshCaptcha()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-muted/40 to-background p-4">
      <Card className="w-full max-w-md border-primary/20 shadow-xl">
        <CardHeader className="text-center pb-3">
          <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-primary flex items-center justify-center shadow-md shadow-primary/20">
            <Sprout className="h-7 w-7 text-primary-foreground" />
          </div>
          <CardTitle className="text-xl font-bold">豆芽AI · 焕影统一认证</CardTitle>
          <CardDescription>
            {user
              ? "确认授权当前豆芽AI账号登录焕影工作台"
              : "请先登录或注册您的豆芽AI账号，完成认证后自动返回焕影"}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {checking ? (
            <div className="py-10 text-center text-sm text-muted-foreground">正在检查登录状态...</div>
          ) : authorized ? (
            <div className="py-6 text-center space-y-3">
              <CheckCircle2 className="h-14 w-14 text-emerald-500 mx-auto" />
              <div className="font-semibold text-foreground">认证已通过，正在返回焕影</div>
              <p className="text-xs text-muted-foreground">若窗口未自动关闭，请手动关闭本页回到焕影即可。</p>
            </div>
          ) : user ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-muted/30 p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-foreground">{user.username || user.email}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{user.email}</div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600">
                  <ShieldCheck className="h-3.5 w-3.5" /> 已登录
                </span>
              </div>
              <Button
                className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-2"
                onClick={() => void sendAuthToOpener(user)}
              >
                确认授权并登录焕影 <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="w-full gap-1.5 text-xs"
                onClick={() => {
                  clearDouyaSession()
                  setUser(null)
                  void refreshCaptcha()
                }}
              >
                <LogOut className="h-3.5 w-3.5" /> 切换其他豆芽AI账号
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5">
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
                  onKeyDown={(e) => { if (e.key === "Enter" && slideVerified) void handleSubmit() }}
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
                onClick={() => void handleSubmit()}
              >
                {loading ? "认证中..." : mode === "login" ? "登录并授权焕影" : "注册并授权焕影"}
              </Button>
              <button
                type="button"
                className="w-full text-sm text-primary hover:underline"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login")
                  void refreshCaptcha()
                }}
              >
                {mode === "login" ? "没有账号？立即注册" : "已有账号？去登录"}
              </button>
            </div>
          )}
        </CardContent>
      </Card>
      <Toaster position="top-center" richColors />
    </div>
  )
}
