import { Toaster } from "sonner"
import { AdminLogin } from "@/components/admin/AdminLogin"
import { AdminSidebar } from "@/components/admin/AdminSidebar"
import { OverviewTab } from "@/components/admin/OverviewTab"
import { UsersTab } from "@/components/admin/UsersTab"
import { PaymentsTab } from "@/components/admin/PaymentsTab"
import { TransactionsTab } from "@/components/admin/TransactionsTab"
import { KeysTab } from "@/components/admin/KeysTab"
import { RhPoolTab } from "@/components/admin/RhPoolTab"
import { SettingsTab } from "@/components/admin/SettingsTab"
import { ApiLogsTab } from "@/components/admin/ApiLogsTab"
import { LoginLogsTab } from "@/components/admin/LoginLogsTab"
import { LicenseTab } from "@/components/admin/LicenseTab"
import { PricingTab } from "@/components/admin/PricingTab"
import { CustomModelsTab } from "@/components/admin/CustomModelsTab"
import type { useAdmin } from "./useAdmin"
import { BarChart3, Users, Wallet, ReceiptText, KeyRound, LogOut, ShieldCheck, Plus, Database, Settings2, ScrollText, Ticket, Tag, Boxes } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import { ManualChargeDialog } from "@/components/admin/ManualChargeDialog"
import { useState } from "react"

export function AdminPage(p: ReturnType<typeof useAdmin>) {
  const isDesktop = useIsDesktop()
  const [chargeOpen, setChargeOpen] = useState(false)

  if (!p.isLoggedIn) {
    return (
      <>
        <AdminLogin loggingIn={p.loggingIn} loginErr={p.loginErr} onLogin={p.login} />
        <Toaster position="top-center" richColors />
      </>
    )
  }

  const tabs = [
    { key: "overview" as const, label: "概览", icon: BarChart3 },
    { key: "payments" as const, label: "审核", icon: Wallet, badge: p.stats?.pendingCharge ?? 0 },
    { key: "users" as const, label: "用户", icon: Users },
    { key: "transactions" as const, label: "流水", icon: ReceiptText },
    { key: "logs" as const, label: "日志", icon: ScrollText },
    { key: "keys" as const, label: "密钥", icon: KeyRound },
    { key: "pricing" as const, label: "定价", icon: Tag },
    { key: "custommodels" as const, label: "模型管理", icon: Boxes },
    { key: "licenses" as const, label: "会员管理", icon: Ticket },
    { key: "rhpool" as const, label: "RH池", icon: Database },
    { key: "settings" as const, label: "设置", icon: Settings2 },
  ]

  if (isDesktop) {
    // ============ 桌面布局 ============
    return (
      <div className="min-h-screen bg-background flex flex-row">
        <AdminSidebar
          active={p.activeTab}
          pendingCount={p.stats?.pendingCharge ?? 0}
          onSelect={p.setActiveTab}
          onLogout={p.logout}
          desktop
        />
        <main className="flex-1 min-w-0 bg-gradient-to-br from-background via-secondary/20 to-card relative">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-primary/60 to-primary/20" />
          <div className="absolute -top-20 -right-20 w-80 h-80 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
          <div className="max-w-[1400px] mx-auto px-6 py-8 relative animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex mb-6 items-center gap-3 justify-between">
              <div className="flex items-center gap-3">
                <div className="h-8 w-1 rounded-full bg-primary" />
                <div>
                  <h1 className="text-xl font-bold tracking-tight">
                    豆芽AI <span className="text-primary">管理后台</span>
                  </h1>
                  <p className="text-xs text-muted-foreground">管理用户、审核充值、查看全量流水与密钥</p>
                </div>
              </div>
              <Button onClick={() => setChargeOpen(true)} className="bg-primary text-primary-foreground h-9 shrink-0">
                <Plus className="w-4 h-4 mr-1" />手动充值
              </Button>
            </div>
            <div className="rounded-xl border border-border/60 bg-card shadow-lg p-6">
              {p.activeTab === "overview" && <OverviewTab stats={p.stats} loading={p.statsLoading} onSweepStuck={p.sweepStuckJobs} onRefresh={p.reloadStats} sweepRecords={p.sweepRecords} sweepTotal={p.sweepTotal} sweepRefundTotal={p.sweepRefundTotal} />}
              {p.activeTab === "users" && (
                <UsersTab users={p.users} total={p.usersTotal} loading={p.usersLoading} page={p.userPage} pageSize={p.pageSize} query={p.userQuery} onQueryChange={p.setUserQuery} onPageChange={p.setUserPage} onReload={p.reloadUsers} onAdjust={p.adjustBalance} onClear={p.clearBalance} onDelete={p.deleteAdminUser} onUpdate={p.updateAdminUser} />
              )}
              {p.activeTab === "payments" && (
                <PaymentsTab payments={p.payments} total={p.paymentsTotal} loading={p.paymentsLoading} status={p.payStatus} page={p.payPage} pageSize={p.pageSize} onStatusChange={p.setPayStatus} onPageChange={p.setPayPage} onReload={p.reloadPayments} onReview={p.reviewPayment} />
              )}
              {p.activeTab === "transactions" && (
                <TransactionsTab transactions={p.transactions} total={p.txTotal} loading={p.txLoading} page={p.txPage} pageSize={p.pageSize} txUser={p.txUser} onTxUserChange={p.setTxUser} onPageChange={p.setTxPage} onReload={p.reloadTransactions} />
              )}
              {p.activeTab === "loginlogs" && (
                <LoginLogsTab items={p.loginLogs} total={p.loginLogsTotal} loading={p.loginLogsLoading} page={p.loginLogsPage} pageSize={p.pageSize} onlyFailed={p.loginLogsOnlyFailed} role={p.loginLogsRole} onOnlyFailedChange={(v: boolean) => { p.setLoginLogsOnlyFailed(v); p.setLoginLogsPage(1) }} onRoleChange={(v: string) => { p.setLoginLogsRole(v); p.setLoginLogsPage(1) }} onPageChange={p.setLoginLogsPage} onReload={p.reloadLoginLogs} onClear={p.clearLoginLogs} />
              )}
              {p.activeTab === "logs" && <ApiLogsTab items={p.adminLogs} total={p.logsTotal} loading={p.logsLoading} page={p.logsPage} pageSize={p.pageSize} onPageChange={p.setLogsPage} onReload={p.reloadAdminLogs} />}
              {p.activeTab === "keys" && (
                <KeysTab keys={p.keys} total={p.keysTotal} loading={p.keysLoading} page={p.keysPage} pageSize={p.pageSize} onPageChange={p.setKeysPage} onReload={p.reloadKeys} onToggle={p.toggleKey} onCreate={p.createAdminKey} onUpdate={p.updateAdminKey} onDelete={p.deleteAdminKey} />
              )}
              {p.activeTab === "pricing" && (
                <PricingTab
                  overrides={p.pricingOverrides}
                  loading={p.pricingLoading}
                  onReload={p.reloadPricing}
                  onSave={p.savePricing}
                  onReset={p.resetPricing}
                  rateSyncing={p.rateSyncing}
                  onSyncRates={p.syncPricingRates}
                />
              )}
              {p.activeTab === "custommodels" && (
                <CustomModelsTab
                  items={p.customModels}
                  loading={p.customModelsLoading}
                  onReload={p.reloadCustomModels}
                  onSave={p.saveCustomModel}
                  onToggle={p.toggleCustomModel}
                  onDelete={p.deleteCustomModel}
                />
              )}
              {p.activeTab === "licenses" && <LicenseTab />}
              {p.activeTab === "rhpool" && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-primary/30 bg-gradient-to-r from-primary/10 via-card to-card p-4 flex items-center gap-3 shadow-sm">
                    <div className="h-9 w-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-md">
                      <Database className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-foreground">RH 上游密钥池</div>
                      <div className="text-xs text-muted-foreground">新用户注册时自动领取 1 个空闲 RH Key；上游调用按用户自己的 Key 请求</div>
                    </div>
                  </div>
                  <RhPoolTab
                    items={p.rhPool}
                    total={p.rhPoolTotal}
                    free={p.rhPoolFree}
                    assigned={p.rhPoolAssigned}
                    disabled={p.rhPoolDisabled}
                    reclaim={p.rhPoolReclaim}
                    onRebindOriginal={p.rebindRhKeyOriginal}
                    loading={p.rhPoolLoading}
                    page={p.rhPoolPage}
                    pageSize={p.pageSize}
                    onPageChange={p.setRhPoolPage}
                    statusFilter={p.rhPoolStatus}
                    onStatusChange={p.setRhPoolStatus}
                    onImport={p.importRhKeys}
                    onRelease={p.releaseRhKey}
                    onDelete={p.deleteRhKey}
                    onDisable={p.disableRhKey}
                    onEnable={p.enableRhKey}
                    onReload={p.reloadRhPool}
                    onLookupUser={p.lookupUserRhKeys}
                    onGrantKey={p.grantRhKey}
                    onAssignKey={p.assignRhKey}
                    onGrantExternal={p.grantExternalRhKey}
                  />
                </div>
              )}
              {p.activeTab === "settings" && (
                <div className="space-y-6">
                  <SettingsTab
                    items={p.settings}
                    loading={p.settingsLoading}
                    onReload={p.reloadSettings}
                    onSave={p.saveSettings}
                    channelStatus={p.channelStatus}
                    channelLoading={p.channelLoading}
                    onReloadChannel={p.reloadChannelStatus}
                  />
                  <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
                    <RhPoolTab
                      items={p.rhPool}
                      total={p.rhPoolTotal}
                      free={p.rhPoolFree}
                      assigned={p.rhPoolAssigned}
                      disabled={p.rhPoolDisabled}
                      reclaim={p.rhPoolReclaim}
                      onRebindOriginal={p.rebindRhKeyOriginal}
                      loading={p.rhPoolLoading}
                      page={p.rhPoolPage}
                      pageSize={p.pageSize}
                      onPageChange={p.setRhPoolPage}
                      statusFilter={p.rhPoolStatus}
                      onStatusChange={p.setRhPoolStatus}
                      onImport={p.importRhKeys}
                      onRelease={p.releaseRhKey}
                      onDelete={p.deleteRhKey}
                      onDisable={p.disableRhKey}
                      onEnable={p.enableRhKey}
                      onReload={p.reloadRhPool}
                      compact
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
        <ManualChargeDialog
          open={chargeOpen}
          onOpenChange={setChargeOpen}
          adminPwd={p.pwd}
          onCharge={async (uid, delta, reason) => {
            await p.adjustBalance(uid, delta, reason)
          }}
        />
        <Toaster position="top-center" richColors />
      </div>
    )
  }

  // ============ 移动布局 ============
  return (
    <div className="min-h-screen bg-background flex flex-col pb-20">
      <div className="sticky top-0 z-20 h-12 bg-card/95 backdrop-blur border-b border-border flex items-center justify-between px-3 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm">豆芽管理</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button size="sm" className="h-8 px-2.5 bg-primary text-primary-foreground text-xs" onClick={() => setChargeOpen(true)}>
            <Plus className="w-3.5 h-3.5 mr-0.5" />充值
          </Button>
          <Button variant="ghost" size="sm" className="text-muted-foreground h-8 px-2" onClick={p.logout}>
            <LogOut className="w-4 h-4 mr-1" />退出
          </Button>
        </div>
      </div>

      <main className="flex-1 min-w-0 bg-gradient-to-br from-background via-secondary/20 to-card">
        <div className="px-3 py-4">
          <div className="rounded-xl border bg-card p-3">
            {p.activeTab === "overview" && <OverviewTab stats={p.stats} loading={p.statsLoading} onSweepStuck={p.sweepStuckJobs} onRefresh={p.reloadStats} sweepRecords={p.sweepRecords} sweepTotal={p.sweepTotal} sweepRefundTotal={p.sweepRefundTotal} />}
            {p.activeTab === "users" && (
              <UsersTab users={p.users} total={p.usersTotal} loading={p.usersLoading} page={p.userPage} pageSize={p.pageSize} query={p.userQuery} onQueryChange={p.setUserQuery} onPageChange={p.setUserPage} onReload={p.reloadUsers} onAdjust={p.adjustBalance} onClear={p.clearBalance} onDelete={p.deleteAdminUser} onUpdate={p.updateAdminUser} />
            )}
            {p.activeTab === "payments" && (
              <PaymentsTab payments={p.payments} total={p.paymentsTotal} loading={p.paymentsLoading} status={p.payStatus} page={p.payPage} pageSize={p.pageSize} onStatusChange={p.setPayStatus} onPageChange={p.setPayPage} onReload={p.reloadPayments} onReview={p.reviewPayment} />
            )}
            {p.activeTab === "transactions" && (
              <TransactionsTab transactions={p.transactions} total={p.txTotal} loading={p.txLoading} page={p.txPage} pageSize={p.pageSize} txUser={p.txUser} onTxUserChange={p.setTxUser} onPageChange={p.setTxPage} onReload={p.reloadTransactions} />
            )}
            {p.activeTab === "keys" && (
              <KeysTab keys={p.keys} total={p.keysTotal} loading={p.keysLoading} page={p.keysPage} pageSize={p.pageSize} onPageChange={p.setKeysPage} onReload={p.reloadKeys} onToggle={p.toggleKey} onCreate={p.createAdminKey} onUpdate={p.updateAdminKey} onDelete={p.deleteAdminKey} />
            )}
            {p.activeTab === "pricing" && (
              <PricingTab
                overrides={p.pricingOverrides}
                loading={p.pricingLoading}
                onReload={p.reloadPricing}
                onSave={p.savePricing}
                onReset={p.resetPricing}
                rateSyncing={p.rateSyncing}
                onSyncRates={p.syncPricingRates}
              />
            )}
            {p.activeTab === "custommodels" && (
              <CustomModelsTab
                items={p.customModels}
                loading={p.customModelsLoading}
                onReload={p.reloadCustomModels}
                onSave={p.saveCustomModel}
                onToggle={p.toggleCustomModel}
                onDelete={p.deleteCustomModel}
              />
            )}
            {p.activeTab === "licenses" && <LicenseTab />}
            {p.activeTab === "rhpool" && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-card to-card p-3 flex items-center gap-2 shadow-lg">
                  <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-md">
                    <Database className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <div className="font-semibold text-foreground">RH 上游密钥池</div>
                    <div className="text-muted-foreground">新用户注册自动领取 1 个空闲 RH Key</div>
                  </div>
                </div>
                <RhPoolTab
                  items={p.rhPool}
                  total={p.rhPoolTotal}
                  free={p.rhPoolFree}
                  assigned={p.rhPoolAssigned}
                  disabled={p.rhPoolDisabled}
                  reclaim={p.rhPoolReclaim}
                  onRebindOriginal={p.rebindRhKeyOriginal}
                  loading={p.rhPoolLoading}
                  page={p.rhPoolPage}
                  pageSize={p.pageSize}
                  onPageChange={p.setRhPoolPage}
                  statusFilter={p.rhPoolStatus}
                  onStatusChange={p.setRhPoolStatus}
                  onImport={p.importRhKeys}
                  onRelease={p.releaseRhKey}
                  onDelete={p.deleteRhKey}
                  onDisable={p.disableRhKey}
                  onEnable={p.enableRhKey}
                  onReload={p.reloadRhPool}
                  onLookupUser={p.lookupUserRhKeys}
                  onGrantKey={p.grantRhKey}
                  onAssignKey={p.assignRhKey}
                    onGrantExternal={p.grantExternalRhKey}
                />
              </div>
            )}
            {p.activeTab === "settings" && (
              <div className="space-y-4">
                <SettingsTab
                  items={p.settings}
                  loading={p.settingsLoading}
                  onReload={p.reloadSettings}
                  onSave={p.saveSettings}
                  channelStatus={p.channelStatus}
                  channelLoading={p.channelLoading}
                  onReloadChannel={p.reloadChannelStatus}
                />
                <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
                  <RhPoolTab
                    items={p.rhPool}
                    total={p.rhPoolTotal}
                    free={p.rhPoolFree}
                    assigned={p.rhPoolAssigned}
                    disabled={p.rhPoolDisabled}
                    reclaim={p.rhPoolReclaim}
                    onRebindOriginal={p.rebindRhKeyOriginal}
                    loading={p.rhPoolLoading}
                    page={p.rhPoolPage}
                    pageSize={p.pageSize}
                    onPageChange={p.setRhPoolPage}
                    statusFilter={p.rhPoolStatus}
                    onStatusChange={p.setRhPoolStatus}
                    onImport={p.importRhKeys}
                    onRelease={p.releaseRhKey}
                    onDelete={p.deleteRhKey}
                    onDisable={p.disableRhKey}
                    onEnable={p.enableRhKey}
                    onReload={p.reloadRhPool}
                    compact
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-gradient-to-b from-card/95 to-card backdrop-blur border-t border-border shadow-lg">
        <div className="flex h-16 overflow-x-auto no-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon
            const active = p.activeTab === t.key
            return (
              <button key={t.key} onClick={() => p.setActiveTab(t.key)}
                className={cn("flex shrink-0 flex-col items-center justify-center gap-0.5 px-4 min-w-[68px] rounded-2xl relative", active ? "text-primary" : "text-muted-foreground")}>
                <div className="relative">
                  <Icon className={cn("w-5 h-5", active && "stroke-[2.5]")} />
                  {t.badge && t.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                      {t.badge > 99 ? "99+" : t.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium whitespace-nowrap">{t.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
      <ManualChargeDialog
        open={chargeOpen}
        onOpenChange={setChargeOpen}
        adminPwd={p.pwd}
        onCharge={async (uid, delta, reason) => {
          await p.adjustBalance(uid, delta, reason)
        }}
      />
      <Toaster position="top-center" richColors />
    </div>
  )
}
