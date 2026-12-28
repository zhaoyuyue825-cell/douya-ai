import { WalletPage } from "./WalletPage"
import { useWallet } from "./useWallet"

export default function WalletRoute() {
  const vm = useWallet()
  return <WalletPage {...vm} />
}
