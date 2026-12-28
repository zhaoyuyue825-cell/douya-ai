import { DocsPage } from "./DocsPage"
import { useDocs } from "./useDocs"

export default function DocsRoute() {
  const vm = useDocs()
  return <DocsPage {...vm} />
}
