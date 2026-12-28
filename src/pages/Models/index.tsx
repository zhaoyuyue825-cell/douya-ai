import { ModelsPage } from "./ModelsPage"
import { useModels } from "./useModels"

export default function ModelsRoute() {
  const vm = useModels()
  return <ModelsPage {...vm} />
}
