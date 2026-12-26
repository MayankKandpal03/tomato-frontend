import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

export type Role = "customer" | "restaurant" | "rider" | "admin"
export type User = {
  id: string
  name: string
  role: Role
  token: string
  address?: string
  home?: Point
  max_load_g?: number
  load_g?: number
  active_orders?: number
  reserved_slots?: number
}
export type Point = { lat: number; lng: number }
export type Session = { users: User[]; near?: Point; mockPayments?: boolean }
export type Shop = Point & {
  id: string
  name: string
  avg_prep_minutes: number
  is_open: boolean
  distance_m: number
  cuisine: string
  description: string
  address: string
  opens_at: string
  closes_at: string
}
export type Dish = {
  id: string
  name: string
  description: string
  daily_quantity: number
  portion_size: number
  unit: string
  grams_per_piece?: number
  portion_g: number
  price: number
  remaining: number
  available: boolean
  orderable: boolean
}
export type Item = { dish_id: string; name: string; quantity: number; price: number }
export type Quote = {
  load_g: number
  subtotal: number
  distance_m: number
  delivery_fee: number
  total: number
  waived_amount: number
  plan: string
}
export type Order = Quote & {
  id: string
  status: string
  payment_status: string
  items: Item[]
  payment_expires_at?: string
  delivered_at?: string
  pickup_address?: string
  remaining_m?: number
  restaurant_id: string
  rider_id: string | null
  created_at: string
  pickup: Point
  drop: Point
  address?: string
  note?: string
  eta_at: string | null
  eta_seconds: number | null
  stale: boolean
  batched: boolean
  stops_before_you: number
  version: number
  cancel_reason?: string
}
export const money = (n: number) =>
  (n / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" })
export const short = (id: string) => "#" + id.slice(0, 8).toUpperCase()
export const words = (s: string) =>
  s
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (l) => l.toUpperCase())
export const terminal = (o: Order) => ["CANCELLED", "DELIVERED"].includes(o.status)
export const auth = (token: string) => ({ Authorization: "Bearer " + token })
export const problem = (err: unknown) =>
  err instanceof Error ? err.message : "Could not complete this request."

export async function request<T>(
  path: string,
  token = "",
  body?: unknown,
  key?: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api" + path, {
    method: body === undefined ? "GET" : "POST",
    signal,
    cache: "no-store",
    headers: {
      ...(token && auth(token)),
      ...(key && { "Idempotency-Key": key }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const retry = response.headers.get("Retry-After")
    throw new Error(
      (data?.error?.message ?? "Request failed (" + response.status + ").") +
        (retry ? " Try again in " + retry + " seconds." : ""),
    )
  }
  if (!data) throw new Error("The delivery API did not return an answer.")
  return data
}

// Each read belongs to a single account and URL, even when a user switches roles mid-poll.
export function useRead<T>(path: string | null, token: string, interval = 0, revision = 0) {
  const [value, setValue] = useState<{ path: string; token: string; data: T }>()
  const [error, setError] = useState("")
  useEffect(() => {
    setError("")
    if (!path) return
    const ctrl = new AbortController()
    let timer: number
    async function load(url: string) {
      try {
        const data = await request<T>(url, token, undefined, undefined, ctrl.signal)
        if (!ctrl.signal.aborted) {
          setValue({ path: url, token, data })
          setError("")
        }
      } catch (e) {
        if (!ctrl.signal.aborted) setError(problem(e))
      }
      if (interval && !ctrl.signal.aborted) timer = window.setTimeout(() => load(url), interval)
    }
    void load(path)
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [path, token, interval, revision])
  return {
    data: value && value.path === path && value.token === token ? value.data : undefined,
    error,
  }
}

export function useAction() {
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  async function run(task: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    try {
      await task()
    } catch (err) {
      toast.error(problem(err))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { busy, run }
}

export async function demoSession(): Promise<Session> {
  type Credential = Pick<User, "id" | "token">
  const actors = await request<Record<string, Credential[]>>("/demo/session", "", {})
  const users = await Promise.all(
    (["customers", "restaurants", "riders"] as const).map(async (role) => {
      const { token } = actors[role][0]
      return { ...(await request<User>("/auth/me", token)), token }
    }),
  )
  const shop = await request<Shop>("/restaurants/" + users[1].id, users[1].token)
  return { users, near: { lat: shop.lat, lng: shop.lng }, mockPayments: true }
}
