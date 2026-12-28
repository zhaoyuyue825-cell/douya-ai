import { cn } from "@/lib/utils"

const SECTIONS = [
  { id: "quickstart", title: "快速开始" },
  { id: "auth", title: "鉴权" },
  { id: "models", title: "模型清单" },
  { id: "chat", title: "语言对话" },
  { id: "images-gen", title: "文生图" },
  { id: "images-edit", title: "图生图" },
  { id: "videos-gen", title: "文生视频" },
  { id: "list-models", title: "模型列表接口" },
  { id: "errors", title: "错误码" },
  { id: "sdk", title: "SDK 示例" },
]

export function DocsSidebar({ active, onJump }: { active: string; onJump: (id: string) => void }) {
  return (
    <nav className="rounded-2xl bg-card shadow-sm border border-border p-3 sticky top-4">
      <div className="px-3 py-2 text-xs font-semibold text-muted-foreground tracking-widest uppercase">
        API 文档
      </div>
      <ul className="space-y-0.5">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <button
              onClick={() => onJump(s.id)}
              className={cn(
                "w-full text-left px-3 py-1.5 rounded-md text-sm transition-colors",
                active === s.id
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {s.title}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 pt-3 border-t border-dashed border-border px-3 text-[11px] text-muted-foreground leading-relaxed">
        接口兼容 OpenAI 格式，替换 base_url 即可使用。
      </div>
    </nav>
  )
}
