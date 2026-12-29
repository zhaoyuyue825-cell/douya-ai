import { lazy, Suspense } from "react"
import { Routes, Route, Navigate } from "react-router-dom"
import { ConsoleLayout } from "./components/console/ConsoleLayout"

// 页面按需加载：访问到对应路由时才下载该页代码，避免整站打成一个大包拖慢首屏。
const ModelsRoute = lazy(() => import("./pages/Models/index.tsx"))
const OverviewRoute = lazy(() => import("./pages/Overview/index.tsx"))
const TokensRoute = lazy(() => import("./pages/Tokens/index.tsx"))
const DocsRoute = lazy(() => import("./pages/Docs/index.tsx"))
const WalletRoute = lazy(() => import("./pages/Wallet/index.tsx"))
const AdminRoute = lazy(() => import("./pages/Admin/index.tsx"))
const AdminMobileRoute = lazy(() => import("./pages/AdminMobile/index.tsx"))
const MembershipRoute = lazy(() => import("./pages/Membership/index.tsx"))
const HuanyingAuthRoute = lazy(() => import("./pages/HuanyingAuth/HuanyingAuthPage.tsx"))
const WoodpeckerRecoveryRoute = lazy(() =>
  import("./pages/WoodpeckerRecovery/WoodpeckerRecoveryPage").then((m) => ({
    default: m.WoodpeckerRecoveryPage,
  })),
)

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<ModelsRoute />} />
        <Route path="/console" element={<ConsoleLayout />}>
          <Route index element={<OverviewRoute />} />
          <Route path="tokens" element={<TokensRoute />} />
          <Route path="docs" element={<DocsRoute />} />
          <Route path="wallet" element={<WalletRoute />} />
          <Route path="membership" element={<MembershipRoute />} />
        </Route>
        <Route path="/admin" element={<AdminRoute />} />
        <Route path="/admin-m" element={<AdminMobileRoute />} />
        <Route path="/auth/huanying" element={<HuanyingAuthRoute />} />
        <Route
          path="/woodpecker/verify-email"
          element={<WoodpeckerRecoveryRoute mode="verify" />}
        />
        <Route
          path="/woodpecker/reset-password"
          element={<WoodpeckerRecoveryRoute mode="reset" />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
