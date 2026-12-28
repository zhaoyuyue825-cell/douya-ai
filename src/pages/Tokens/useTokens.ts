import { useCallback, useEffect, useState } from "react"
import { listKeys, createKey, updateKey, deleteKey, renewKey, fetchWallet, type ApiKeyItem } from "@/lib/api"

export type KeyFormState = {
  id?: string
  display_name: string
  total_quota: number // 0 = unlimited
  group: "all" | "image" | "video" | "custom"
  group_models: string[]
  group_discount: number
  ip_whitelist: string
}

const emptyForm: KeyFormState = {
  display_name: "",
  total_quota: 0, // 0 = 不限制，直接用钱包余额
  group: "all",
  group_models: [],
  group_discount: 1.0,
  ip_whitelist: "",
}

export function useTokens() {
  const [keys, setKeys] = useState<ApiKeyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<KeyFormState>(emptyForm)
  const [isEdit, setIsEdit] = useState(false)
  const [createdKey, setCreatedKey] = useState<string>("")
  const [createdHint, setCreatedHint] = useState<string>("")
  const [successOpen, setSuccessOpen] = useState(false)
  const [baseUrlOpen, setBaseUrlOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ApiKeyItem | null>(null)
  const [renewTarget, setRenewTarget] = useState<ApiKeyItem | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [errMsg, setErrMsg] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const items = await listKeys()
      setKeys(items)
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "加载失败")
    } finally {
      setLoading(false)
    }
  }, [])

  const loadBalance = useCallback(async () => {
    try {
      const w = await fetchWallet()
      setBalance(w.balance)
    } catch (_) {
      setBalance(null)
    }
  }, [])

  useEffect(() => { load(); loadBalance() }, [load, loadBalance])

  const filtered = keys.filter((k) => {
    if (!search) return true
    const s = search.toLowerCase()
    return k.display_name.toLowerCase().includes(s) || k.key_prefix.toLowerCase().includes(s)
  })

  function openCreate() {
    setForm({ ...emptyForm })
    setIsEdit(false)
    setFormOpen(true)
  }
  function openEdit(k: ApiKeyItem) {
    setForm({
      id: k.id,
      display_name: k.display_name,
      total_quota: k.total_quota || 0,
      group: (k.group as KeyFormState["group"]) || "all",
      group_models: k.group_models || [],
      group_discount: k.group_discount || 1.0,
      ip_whitelist: k.ip_whitelist || "",
    })
    setIsEdit(true)
    setFormOpen(true)
  }

  async function submitForm() {
    try {
      if (isEdit && form.id) {
        await updateKey(form.id, {
          display_name: form.display_name,
          total_quota: form.total_quota,
          group: form.group,
          group_models: form.group_models,
          group_discount: form.group_discount,
          ip_whitelist: form.ip_whitelist,
        })
        setFormOpen(false)
        await load()
      } else {
        const resp = await createKey({
          display_name: form.display_name || "未命名",
          total_quota: form.total_quota,
          group: form.group,
          group_models: form.group_models,
          group_discount: form.group_discount,
          ip_whitelist: form.ip_whitelist,
        })
        setFormOpen(false)
        setCreatedKey(resp.api_key)
        setCreatedHint(resp.hints?.reserve_hint || "")
        setSuccessOpen(true)
        await load()
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "保存失败")
      setTimeout(() => setErrMsg(""), 2500)
    }
  }

  async function toggleStatus(k: ApiKeyItem) {
    const next = k.status === "enabled" ? "disabled" : "enabled"
    try {
      await updateKey(k.id, { status: next })
      await load()
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "更新失败")
      setTimeout(() => setErrMsg(""), 2500)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteKey(deleteTarget.id)
      setDeleteTarget(null)
      await load()
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "删除失败")
      setTimeout(() => setErrMsg(""), 2500)
    }
  }

  async function deleteSelected() {
    if (!selected.size) return
    try {
      for (const id of selected) await deleteKey(id)
      setSelected(new Set())
      await load()
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "批量删除失败")
      setTimeout(() => setErrMsg(""), 2500)
    }
  }

  function toggleSelect(id: string) {
    const n = new Set(selected)
    if (n.has(id)) n.delete(id); else n.add(id)
    setSelected(n)
  }
  function toggleSelectAll() {
    if (selected.size === filtered.length) setSelected(new Set())
    else setSelected(new Set(filtered.map((k) => k.id)))
  }

  function openRenew(k: ApiKeyItem) {
    setRenewTarget(k)
    loadBalance()
  }

  async function confirmRenew(amount: number) {
    if (!renewTarget) return
    try {
      await renewKey(renewTarget.id, amount)
      setRenewTarget(null)
      await Promise.all([load(), loadBalance()])
    } catch (e) {
      throw e
    }
  }

  return {
    keys: filtered, loading, search, setSearch,
    selected, toggleSelect, toggleSelectAll,
    formOpen, setFormOpen, form, setForm, isEdit, openCreate, openEdit, submitForm,
    createdKey, createdHint, successOpen, setSuccessOpen,
    baseUrlOpen, setBaseUrlOpen,
    deleteTarget, setDeleteTarget, confirmDelete, deleteSelected,
    toggleStatus,
    renewTarget, setRenewTarget, openRenew, confirmRenew, balance,
    errMsg,
    baseUrl: (typeof window !== "undefined") ? window.location.origin + "/v1" : "/v1",
  }
}
