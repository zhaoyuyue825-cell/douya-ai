import { AdminMobilePage } from "./AdminMobilePage"
import { useAdminMobile } from "./useAdminMobile"

export default function AdminMobileRoute() {
  const vm = useAdminMobile()
  return <AdminMobilePage {...vm} />
}