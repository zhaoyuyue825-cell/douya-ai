import { getPocketBaseUrl } from "@/lib/pb"

export type WoodpeckerAdminUser = {
  id: string
  username: string
  email: string
  verified: boolean
  status: "active" | "suspended"
  last_login_at: string
  created: string
}

function adminHeaders(): HeadersInit {
  return { "Content-Type": "application/json", "x-admin-password": localStorage.getItem("admin_pwd") || "" }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getPocketBaseUrl()}${path}`, { ...init, headers: { ...adminHeaders(), ...(init?.headers || {}) } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message || data.error || `请求失败 (${response.status})`)
  return data as T
}

export function listWoodpeckerUsers(query = "") {
  const params = new URLSearchParams({ limit: "200" })
  if (query.trim()) params.set("q", query.trim())
  return request<{ items: WoodpeckerAdminUser[]; total: number }>(`/api/admin/woodpecker/users?${params}`)
}

export function setWoodpeckerUserStatus(id: string, status: "active" | "suspended") {
  return request<{ ok: true; status: string }>("/api/admin/woodpecker/status", { method: "POST", body: JSON.stringify({ id, status }) })
}

export function changeWoodpeckerUserEmail(id: string, email: string) {
  return request<{ ok: true; email: string; verified: false }>("/api/admin/woodpecker/email", { method: "POST", body: JSON.stringify({ id, email }) })
}

export function sendWoodpeckerPasswordReset(id: string) {
  return request<{ ok: true; mail_sent: boolean; error?: string }>("/api/admin/woodpecker/reset", { method: "POST", body: JSON.stringify({ id }) })
}
