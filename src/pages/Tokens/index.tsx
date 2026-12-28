import { TokensPage } from "./TokensPage"
import { useTokens } from "./useTokens"

export default function TokensRoute() {
  const vm = useTokens()
  return <TokensPage {...vm} />
}
