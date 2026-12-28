import { useCallback, useEffect, useState } from "react"
import { fetchWallet, chargeWallet, listTransactions, type WalletSummary } from "@/lib/api"

export type Txn = {
  id: string
  type: "charge" | "consume" | "refund"
  amount: number
  balance_after?: number
  note?: string
  remark?: string
  model_slug?: string
  result_url?: string
  created: string
}

export function useWallet() {
  const [summary, setSummary] = useState<WalletSummary | null>(null)
  const [transactions, setTransactions] = useState<Txn[]>([])
  const [loading, setLoading] = useState(true)
  const [errMsg, setErrMsg] = useState("")
  const [chargeOpen, setChargeOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const load = useCallback(async () => {
    setLoading(true)
    setErrMsg("")
    try {
      const [s, t] = await Promise.all([fetchWallet(), listTransactions(page, 20)])
      setSummary(s)
      setTransactions(t.items || [])
      setTotalPages(Math.max(1, Math.ceil((t.total || 0) / 20)))
    } catch (e) {
      setErrMsg((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => { load() }, [load])

  async function doCharge(amount: number) {
    await chargeWallet(amount)
    await load()
  }

  return {
    summary, transactions, loading, errMsg, load,
    chargeOpen, setChargeOpen, doCharge,
    page, setPage, totalPages,
  }
}
