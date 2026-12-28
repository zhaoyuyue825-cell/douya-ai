import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { KeyRound, Copy, Terminal, ChevronDown } from "lucide-react"
import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"

export function QuickStartCard() {
  const [open, setOpen] = useState(true)
  const steps = [
    { n: 1, icon: KeyRound, title: "创建密钥", desc: "登录后在控制台一键生成 sk-xxx API 密钥" },
    { n: 2, icon: Copy, title: "改 base_url", desc: "把 OpenAI SDK 的 base_url 换成我们的地址" },
    { n: 3, icon: Terminal, title: "开始调用", desc: "用标准接口生图/视频，按次自动扣费" },
  ]
  return (
    <Card className="rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card shadow-md border border-primary/20 p-5 h-full">
      <button
        type="button"
        className="w-full flex items-center justify-between gap-2 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
          <div>
            <h3 className="text-base font-semibold text-foreground">三步开用</h3>
            <p className="text-xs text-muted-foreground">零迁移成本，改一行 base_url 即可</p>
          </div>
        </div>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="mt-4 pt-4 border-t border-dashed border-border">
          <ol className="space-y-3">
            {steps.map((s) => (
              <li key={s.n} className="flex gap-3">
                <div className="shrink-0 h-7 w-7 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-bold">
                  {s.n}
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-foreground flex items-center gap-1.5">
                    <s.icon className="h-3.5 w-3.5 text-primary" />
                    {s.title}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">{s.desc}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-5 space-y-2">
            <Button asChild className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
              <Link to="/console/tokens">去创建密钥</Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link to="/console/docs">查看 API 文档</Link>
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
