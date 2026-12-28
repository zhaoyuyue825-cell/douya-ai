import { useState } from "react"
import { Check, ChevronsUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { MODEL_CN } from "@/lib/api"

const ALL_MODELS = Object.keys(MODEL_CN)

export function ModelMultiSelect({ selected, onChange }: { selected: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const toggle = (slug: string) => {
    if (selected.includes(slug)) onChange(selected.filter((s) => s !== slug))
    else onChange([...selected, slug])
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between min-h-[42px] h-auto font-normal flex-wrap gap-1 px-3"
        >
          {selected.length === 0 ? (
            <span className="text-muted-foreground">请选择该令牌支持的模型, 留空支持所有模型</span>
          ) : (
            <span className="flex flex-wrap gap-1 justify-start">
              {selected.map((slug) => (
                <Badge key={slug} variant="secondary" className="font-normal">
                  {MODEL_CN[slug] || slug}
                </Badge>
              ))}
            </span>
          )}
          <ChevronsUpDown className="ml-1 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder="搜索模型..." />
          <CommandList>
            <CommandEmpty>没找到匹配的模型</CommandEmpty>
            <CommandGroup>
              {ALL_MODELS.map((slug) => (
                <CommandItem key={slug} value={`${MODEL_CN[slug] || slug} ${slug}`} onSelect={() => toggle(slug)}>
                  <Check className={cn("mr-2 h-4 w-4", selected.includes(slug) ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{MODEL_CN[slug] || slug}</span>
                  <span className="ml-2 text-xs text-muted-foreground font-mono truncate">{slug}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
