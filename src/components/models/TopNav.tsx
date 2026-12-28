import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Sprout, LogIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DouyaUserMenu } from "@/components/auth/DouyaUserMenu"
import { DouyaAuthDialog } from "@/components/auth/DouyaAuthDialog"

export function TopNav({ loggedIn, onLoginSuccess }: { loggedIn: boolean; onLoginSuccess?: () => void }) {
  const navigate = useNavigate()
  const [authOpen, setAuthOpen] = useState(false)
  return (
    <header className="sticky top-0 z-30 bg-card/80 backdrop-blur border-b border-border">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 2xl:px-8 h-24 flex items-center gap-6">
        <Link to="/" className="flex items-center gap-3 shrink-0">
          <div className="h-12 w-12 rounded-2xl bg-primary flex items-center justify-center shadow-md shadow-primary/20">
            <Sprout className="h-7 w-7 text-primary-foreground" />
          </div>
          <div className="whitespace-nowrap">
            <div className="font-bold text-foreground leading-tight text-xl 2xl:text-2xl">豆芽AI</div>
            <div className="text-sm text-muted-foreground leading-tight">AI 生图 · 视频接口</div>
          </div>
        </Link>
        <nav className="hidden 2xl:flex flex-1 items-center justify-center gap-6 2xl:gap-8 min-w-0 text-lg 2xl:text-xl font-bold tracking-wide whitespace-nowrap">
          <a href="#models" className="text-foreground/85 hover:text-primary transition-colors px-1.5 py-1 shrink-0">模型市场</a>
          <Link to="/console" className="text-foreground/85 hover:text-primary transition-colors px-1.5 py-1 shrink-0">数据看板</Link>
          <Link to="/console/tokens" className="text-foreground/85 hover:text-primary transition-colors px-1.5 py-1 shrink-0">令牌管理</Link>
          <Link to="/console/wallet" className="text-foreground/85 hover:text-primary transition-colors px-1.5 py-1 shrink-0">钱包管理</Link>
          <Link to="/console/membership" className="text-foreground/85 hover:text-primary transition-colors px-1.5 py-1 shrink-0">会员管理</Link>
        </nav>
        <div className="flex items-center gap-3 shrink-0 ml-auto">
          {loggedIn ? (
            <>
              <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground h-12 px-6 text-lg font-semibold whitespace-nowrap" onClick={() => navigate("/console/tokens")}>
                令牌管理
              </Button>
              <DouyaUserMenu className="flex items-center gap-2" />
            </>
          ) : (
            <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground h-12 px-6 text-lg font-semibold whitespace-nowrap" onClick={() => setAuthOpen(true)}>
              <LogIn className="h-5 w-5 mr-2" />登录
            </Button>
          )}
        </div>
      </div>
      <DouyaAuthDialog open={authOpen} onOpenChange={setAuthOpen} onSuccess={onLoginSuccess} />
    </header>
  )
}
