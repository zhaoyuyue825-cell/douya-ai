import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { fetchLoginCaptcha } from "@/lib/douyaAuth"
import { Lock, ShieldCheck } from "lucide-react"

export function AdminLogin(props: {
  loggingIn: boolean
  loginErr: string
  onLogin: (account: string, pwd: string, captchaAnswer: string, captchaToken: string) => void
}) {
  const [account, setAccount] = useState("admin")
  const [val, setVal] = useState("")
  const [capAns, setCapAns] = useState("")
  const [capToken, setCapToken] = useState("")
  const [capSvg, setCapSvg] = useState("")
  const { loggingIn, loginErr, onLogin } = props

  const loadCaptcha = useCallback(async () => {
    try {
      const c = await fetchLoginCaptcha()
      setCapToken(c.token)
      setCapSvg(c.svg)
    } catch {
      setCapToken("")
      setCapSvg("")
    }
  }, [])

  useEffect(() => {
    void loadCaptcha()
  }, [loadCaptcha])

  // 登录失败后旧验证码已作废，自动换一张并清空输入
  useEffect(() => {
    if (loginErr) {
      setCapAns("")
      void loadCaptcha()
    }
  }, [loginErr, loadCaptcha])

  const capReady = capAns.length === 4 && Boolean(capToken)

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-secondary/40 to-card p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
      </div>
      <Card className="w-full max-w-md shadow-xl border-border/60 relative animate-in fade-in slide-in-from-bottom-4 duration-500">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <CardTitle className="text-2xl font-bold">管理员后台</CardTitle>
          <CardDescription className="text-sm">
            豆芽AI · 仅限站点管理员登录
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (account.trim() && val && capReady) onLogin(account.trim(), val, capAns, capToken)
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="admin-user">管理员账号</Label>
              <div className="relative">
                <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="admin-user"
                  autoComplete="username"
                  placeholder="请输入管理员账号"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className="pl-9 focus-visible:ring-primary"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-pwd">密码</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="admin-pwd"
                  type="password"
                  autoComplete="current-password"
                  placeholder="请输入密码"
                  value={val}
                  onChange={(e) => setVal(e.target.value)}
                  className="pl-9 focus-visible:ring-primary"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-cap">图形验证码</Label>
              <div className="flex items-center gap-3">
                <Input
                  id="admin-cap"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="4 位数字"
                  value={capAns}
                  onChange={(e) => setCapAns(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="flex-1 focus-visible:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => { setCapAns(""); void loadCaptcha() }}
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
              {loginErr && (
                <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2">
                  {loginErr}
                </p>
              )}
            </div>
            <Button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground"
              disabled={loggingIn || !account.trim() || !val || !capReady}
            >
              {loggingIn ? "登录中…" : "登 录"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
