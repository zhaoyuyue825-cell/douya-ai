import type { useTokens } from "./useTokens"
import { TokensToolbar } from "@/components/tokens/TokensToolbar"
import { TokensTable } from "@/components/tokens/TokensTable"
import { TokenFormDialog } from "@/components/tokens/TokenFormDialog"
import { CreateKeySuccessDialog } from "@/components/tokens/CreateKeySuccessDialog"
import { ApiBaseUrlDialog } from "@/components/tokens/ApiBaseUrlDialog"
import { DeleteConfirmDialog } from "@/components/tokens/DeleteConfirmDialog"
import { RenewDialog } from "@/components/tokens/RenewDialog"
import { Toaster, toast } from "sonner"
import { useEffect } from "react"

export function TokensPage(p: ReturnType<typeof useTokens>) {
  useEffect(() => {
    if (p.errMsg) toast.error(p.errMsg)
  }, [p.errMsg])

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card shadow-md border border-border p-6">
        <div className="flex items-center gap-3 mb-1">
          <span className="h-2 w-2 rounded-full bg-primary" />
          <h1 className="text-2xl font-bold text-foreground">令牌管理</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          创建 <code className="text-primary font-mono">sk-xxx</code> 密钥后即可用 OpenAI 兼容接口调用模型
        </p>
      </div>

      <TokensToolbar
        search={p.search}
        setSearch={p.setSearch}
        selectedCount={p.selected.size}
        onAdd={p.openCreate}
        onBaseUrl={() => p.setBaseUrlOpen(true)}
        onDeleteSelected={p.deleteSelected}
      />

      <TokensTable
        keys={p.keys}
        selected={p.selected}
        toggleSelect={p.toggleSelect}
        toggleSelectAll={p.toggleSelectAll}
        onEdit={p.openEdit}
        onRenew={p.openRenew}
        onToggleStatus={p.toggleStatus}
        onDelete={(k) => p.setDeleteTarget(k)}
        loading={p.loading}
      />

      <TokenFormDialog
        open={p.formOpen}
        onOpenChange={p.setFormOpen}
        form={p.form}
        setForm={p.setForm}
        onSubmit={p.submitForm}
        isEdit={p.isEdit}
      />
      <CreateKeySuccessDialog
        open={p.successOpen}
        apiKey={p.createdKey}
        hint={p.createdHint}
        onClose={() => p.setSuccessOpen(false)}
      />
      <ApiBaseUrlDialog
        open={p.baseUrlOpen}
        onOpenChange={p.setBaseUrlOpen}
        baseUrl={p.baseUrl}
      />
      <DeleteConfirmDialog
        open={!!p.deleteTarget}
        displayName={p.deleteTarget?.display_name || ""}
        onCancel={() => p.setDeleteTarget(null)}
        onConfirm={p.confirmDelete}
      />
      <RenewDialog
        open={!!p.renewTarget}
        item={p.renewTarget}
        balance={p.balance}
        onOpenChange={(v) => !v && p.setRenewTarget(null)}
        onConfirm={async (amount) => {
          await p.confirmRenew(amount)
          toast.success(`已上调 ¥${amount.toFixed(2)}`, {
            description: "消费上限已更新",
          })
        }}
      />
      <Toaster position="top-center" richColors />
    </div>
  )
}
