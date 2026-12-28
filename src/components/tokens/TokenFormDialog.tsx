import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { KeyFormState } from "@/pages/Tokens/useTokens"
import { ModelMultiSelect } from "./ModelMultiSelect"

export function TokenFormDialog({ open, onOpenChange, form, setForm, onSubmit, isEdit }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  form: KeyFormState
  setForm: (f: KeyFormState) => void
  onSubmit: () => void
  isEdit: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-[calc(100%-2rem)] bg-background">
        <DialogHeader>
          <DialogTitle className="text-foreground text-xl font-bold">
            {isEdit ? "编辑令牌" : "创建新的令牌"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5 py-2">
          <div className="space-y-2">
            <Label className="text-foreground text-sm font-semibold">名称</Label>
            <Input
              className="border-border bg-background text-foreground"
              placeholder="给自己看的备注名"
              value={form.display_name}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            />
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4">
            <Label className="text-foreground text-sm font-semibold">消费上限 (元，可选)</Label>
            <Input
              type="number"
              min={0}
              step="0.01"
              placeholder="留空或 0 = 不限制（直接用钱包余额）"
              className="border-border bg-background text-foreground"
              value={form.total_quota || ""}
              onChange={(e) => setForm({ ...form, total_quota: Number(e.target.value) || 0 })}
            />
            <p className="text-xs text-muted-foreground mt-1">
              调用费用直接从钱包余额实时扣除。这里可给单个密钥设累计消费上限，留空表示不限制（设了上限不能超过当前钱包余额）。
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm">🔗</span>
              <div>
                <div className="text-foreground text-sm font-semibold">访问限制</div>
                <div className="text-xs text-muted-foreground">设置令牌的访问限制</div>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <Label className="text-foreground text-sm font-semibold">模型分组</Label>
              <Select value={form.group} onValueChange={(v: KeyFormState["group"]) => setForm({ ...form, group: v })}>
                <SelectTrigger className="border-border bg-background text-foreground">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部模型</SelectItem>
                  <SelectItem value="image">仅生图 (文生图 + 图生图)</SelectItem>
                  <SelectItem value="video">仅生视频 (文生视频 + 图生视频)</SelectItem>
                  <SelectItem value="custom">自定义选择模型</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.group === "custom" && (
              <div className="mt-3 space-y-2">
                <Label className="text-foreground text-sm font-semibold">模型限制列表</Label>
                <ModelMultiSelect
                  selected={form.group_models}
                  onChange={(models) => setForm({ ...form, group_models: models })}
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-foreground text-sm font-semibold">分组折扣 (1.0 = 原价, 0.7 = 七折)</Label>
            <Input
              type="number"
              min={0.1}
              max={2}
              step="0.1"
              className="border-border bg-background text-foreground"
              value={form.group_discount}
              onChange={(e) => setForm({ ...form, group_discount: Number(e.target.value) || 1 })}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-foreground text-sm font-semibold">IP 白名单 (每行一个, 留空=不限制)</Label>
            <Textarea
              rows={3}
              className="border-border bg-background text-foreground"
              placeholder={"1.2.3.4\n5.6.7.8"}
              value={form.ip_whitelist}
              onChange={(e) => setForm({ ...form, ip_whitelist: e.target.value })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button className="bg-primary hover:bg-primary/90 text-primary-foreground" onClick={onSubmit}>保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
