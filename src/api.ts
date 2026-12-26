import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

export type Role = "customer" | "restaurant" | "rider" | "admin"
export type User = { id: string; name: string; role: Role; token: string }
export type Point = { lat: number; lng: number }
export type Session = { users: User[]; near?: Point }
export type Shop = Point & { id: string; name: string; avg_prep_minutes: number; is_open: boolean }
export type Item = { name: string; quantity: number; price: number }
export type Quote = {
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
  const near = {
    lat: +(28.5 + Math.random() * 0.25).toFixed(5),
    lng: +(77.05 + Math.random() * 0.3).toFixed(5),
  }
  type Credential = Pick<User, "id" | "token">
  const actors = await request<Record<string, Credential[]>>("/eval/actors", "", {
    near,
    customers: 1,
    riders: 1,
    restaurants: 1,
    rider_capacity: 2,
  })
  const users = (["customer", "restaurant", "rider"] as const).map((role) => ({
    ...actors[role + "s"][0],
    role,
    name: "Demo " + role,
  }))
  return { users, near }
}
