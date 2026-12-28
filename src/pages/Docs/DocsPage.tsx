import type { useDocs } from "./useDocs"
import { DocsSidebar } from "@/components/docs/DocsSidebar"
import { DocsContent } from "@/components/docs/DocsContent"
import { Toaster, toast } from "sonner"
import { useEffect } from "react"
import { Skeleton } from "@/components/ui/skeleton"

export function DocsPage(p: ReturnType<typeof useDocs>) {
  useEffect(() => {
    if (p.errMsg) toast.error(p.errMsg)
  }, [p.errMsg])

  function jump(id: string) {
    p.setActiveSection(id)
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card shadow-md border border-border p-6">
        <div className="flex items-center gap-3 mb-1">
          <span className="h-2 w-2 rounded-full bg-primary" />
          <h1 className="text-2xl font-bold text-foreground">API 文档</h1>
        </div>
        <p className="text-sm text-muted-foreground">OpenAI 兼容接口，替换 base_url 即可接入</p>
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-[220px_1fr] gap-5">
        <aside className="hidden 2xl:block">
          <DocsSidebar active={p.activeSection} onJump={jump} />
        </aside>
        <main className="min-w-0">
          {p.loading ? (
            <Skeleton className="h-[600px] rounded-2xl" />
          ) : (
            <DocsContent models={p.models} baseUrl={p.baseUrl()} />
          )}
        </main>
      </div>
      <Toaster position="top-center" richColors />
    </div>
  )
}
