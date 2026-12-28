import { useNavigate } from "react-router-dom"
import { Zap, Shield, Coins, ArrowRight, BookOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useState } from "react"
import { DouyaAuthDialog } from "@/components/auth/DouyaAuthDialog"

export function HeroSection({ loggedIn }: { loggedIn: boolean }) {
  const navigate = useNavigate()
  const [authOpen, setAuthOpen] = useState(false)
  function goConsole() {
    if (loggedIn) navigate("/console/tokens")
    else setAuthOpen(true)
  }
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-card" />
      <div className="absolute top-20 -left-20 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
      <div className="absolute bottom-10 right-10 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative max-w-7xl mx-auto px-6 py-20 2xl:py-28">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/15 text-primary text-xs font-medium mb-6">
            <Zap className="h-3.5 w-3.5" />
            豆芽AI · AI 生图视频接口
          </div>
          <h1 className="text-4xl 2xl:text-6xl font-bold text-foreground leading-tight tracking-tight">
            豆芽
            <br />
            专注<span className="text-primary">AI漫剧制作</span>模型调用
          </h1>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl">
            稳定快速的 AI 生图 / 视频接口, OpenAI 兼容接口, 按次扣费, 价格透明。
            无需折腾代理, 用你熟悉的 openai / requests SDK 直接调用。
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20" onClick={goConsole}>
              立即使用 <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => navigate("/console/docs")}>
              <BookOpen className="h-4 w-4 mr-1" />查看文档
            </Button>
          </div>
          <div className="mt-10 grid grid-cols-3 gap-6 max-w-lg">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Coins className="h-4 w-4 text-primary" />
              按次扣费
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Shield className="h-4 w-4 text-primary" />
              密钥分组限流
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Zap className="h-4 w-4 text-primary" />
              高可用
            </div>
          </div>
        </div>
      </div>
      <DouyaAuthDialog open={authOpen} onOpenChange={setAuthOpen} onSuccess={() => navigate("/console/tokens")} />
    </section>
  )
}
