import { OverviewPage } from "./OverviewPage"
import { useOverview } from "./useOverview"

export default function OverviewRoute() {
  const vm = useOverview()
  return <OverviewPage {...vm} />
}
