import type { useModels } from "./useModels"
import { TopNav } from "@/components/models/TopNav"
import { HeroSection } from "@/components/models/HeroSection"
import { ModelTabs } from "@/components/models/ModelTabs"
import { ImageSubTabs, VideoSubTabs } from "@/components/models/ModelSubTabs"
import { ModelGrid } from "@/components/models/ModelGrid"
import { Toaster, toast } from "sonner"
import { useEffect } from "react"

export function ModelsPage(p: ReturnType<typeof useModels>) {
  useEffect(() => {
    if (p.toast) toast.success(p.toast)
  }, [p.toast])
  return (
    <div className="min-h-screen bg-background">
      <TopNav loggedIn={p.loggedIn} onLoginSuccess={p.refreshLogin} />
      <HeroSection loggedIn={p.loggedIn} />
      <section id="models" className="max-w-7xl mx-auto px-6 py-12">
        <div className="rounded-2xl bg-card shadow-md border border-border p-6 2xl:p-8">
          <div className="flex items-end justify-between mb-6 flex-wrap gap-4">
            <div>
              <div className="inline-block h-1 w-10 rounded-full bg-primary mb-3" />
              <h2 id="pricing" className="text-2xl 2xl:text-3xl font-bold text-foreground">模型与价格</h2>
              <p className="text-muted-foreground text-sm mt-1">展示价为当前参数最低起价，提交按实际参数预估，完成按上游实际费用结算</p>
            </div>
            <ModelTabs active={p.activeTab} onChange={p.setActiveTab} counts={p.counts} />
          </div>

          {(p.activeTab === "image") && (
            <div className="mb-5">
              <ImageSubTabs active={p.imageSub} onChange={p.setImageSub} />
            </div>
          )}
          {(p.activeTab === "video") && (
            <div className="mb-5 space-y-3">
              <VideoSubTabs active={p.videoSub} onChange={p.setVideoSub} />
              {/* 计费方式筛选：按秒与按条的价格口径不同，分开看更直观 */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground">计费方式：</span>
                {([
                  ["all", "全部"],
                  ["call", "按条（不限时长一口价）"],
                  ["second", "按秒"],
                ] as const).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => p.setVideoBilling(v)}
                    className={
                      "rounded-full px-3 py-1 text-xs transition-colors border " +
                      (p.videoBilling === v
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-card-foreground")
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <ModelGrid
            models={p.filtered}
            cn={p.cn}
            price={p.price}
            onCopy={p.copy}
            loading={p.loading}
            topTab={p.activeTab}
          />
        </div>
      </section>
      <footer className="border-t border-dashed border-border bg-card/60 py-6 text-center text-xs text-muted-foreground">
        © 2026 豆芽AI
      </footer>
      <Toaster position="top-center" richColors />
    </div>
  )
}
