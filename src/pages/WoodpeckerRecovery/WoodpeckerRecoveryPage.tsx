import { useEffect, useState, type FormEvent } from "react"
import { CheckCircle2, KeyRound, Loader2, MailCheck } from "lucide-react"
import { useSearchParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getPocketBaseUrl } from "@/lib/pb"

export function WoodpeckerRecoveryPage({ mode }: { mode: "verify" | "reset" }) {
  const [params] = useSearchParams(); const token = params.get("token") || ""
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">(mode === "verify" ? "loading" : "idle")
  const [message, setMessage] = useState(""); const [password, setPassword] = useState(""); const [confirm, setConfirm] = useState("")
  useEffect(() => { if (mode !== "verify") return; void (async () => { try { const response = await fetch(`${getPocketBaseUrl()}/api/collections/woodpecker_users/confirm-verification`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }); if (!response.ok) throw new Error(); setState("success"); setMessage("邮箱验证成功，现在可以回到啄木鸟漫剧登录。") } catch { setState("error"); setMessage("验证链接已过期或已使用，请在软件中重新发送验证邮件。") } })() }, [mode, token])
  async function submit(event: FormEvent) { event.preventDefault(); if (password !== confirm) { setState("error"); setMessage("两次输入的密码不一致"); return } setState("loading"); try { const response = await fetch(`${getPocketBaseUrl()}/api/woodpecker/auth/confirm-reset`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) }); if (!response.ok) throw new Error(); setState("success"); setMessage("密码已重置，旧登录会话已失效，请回到啄木鸟漫剧重新登录。") } catch { setState("error"); setMessage("重置链接已过期或已使用，请重新申请。") } }
  return <main className="min-h-screen bg-background grid place-items-center px-4"><section className="w-full max-w-md rounded-md border bg-card p-6 shadow-sm"><div className="mb-5 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-md bg-primary text-primary-foreground">{mode === "verify" ? <MailCheck className="h-5 w-5"/> : <KeyRound className="h-5 w-5"/>}</div><div><h1 className="text-xl font-semibold">{mode === "verify" ? "验证啄木鸟邮箱" : "重置啄木鸟密码"}</h1><p className="text-sm text-muted-foreground">豆芽AI安全验证服务</p></div></div>
    {mode === "reset" && state !== "success" && <form onSubmit={submit} className="space-y-4"><div className="space-y-1.5"><Label htmlFor="new-password">新密码</Label><Input id="new-password" type="password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} required /></div><div className="space-y-1.5"><Label htmlFor="confirm-password">确认新密码</Label><Input id="confirm-password" type="password" minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} required /></div><Button className="w-full" disabled={state === "loading"}>{state === "loading" ? "正在重置..." : "确认重置"}</Button></form>}
    {mode === "verify" && state === "loading" && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/>正在验证...</div>}
    {message && <div className={`mt-4 flex gap-2 rounded-md p-3 text-sm ${state === "success" ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>{state === "success" && <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5"/>}{message}</div>}
  </section></main>
}
