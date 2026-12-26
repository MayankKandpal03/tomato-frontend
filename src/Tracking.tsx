import { lazy, Suspense, useEffect, useState } from "react"
import { CircleCheck, Clock3 } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { auth, terminal, words, type Point, type Order } from "./api"

const RouteMap = lazy(() => import("./RouteMap"))
type Frame = Pick<
  Order,
  | "remaining_m"
  | "version"
  | "status"
  | "eta_at"
  | "eta_seconds"
  | "stale"
  | "batched"
  | "stops_before_you"
> & { rider: Point | null; offline: boolean | null }

async function listen(
  id: string,
  token: string,
  signal: AbortSignal,
  onData: (frame: Frame) => void,
) {
  const response = await fetch("/api/orders/" + id + "/track", {
    signal,
    headers: { ...auth(token), Accept: "text/event-stream" },
    cache: "no-store",
  })
  if (!response.ok || !response.body) throw new Error(String(response.status))
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ""
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) throw new Error("Disconnected")
      buffer += value
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop()!
      for (const block of blocks) {
        const lines = block.split(/\r?\n/)
        const event = lines
          .find((l) => l.startsWith("event:"))
          ?.slice(6)
          .trim()
        if (event === "end") return
        if (!event) continue
        const data = JSON.parse(
          lines
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5))
            .join("\n"),
        )
        if (event === "error") throw new Error(data.code)
        if (["snapshot", "status", "location"].includes(event) && data.order_id === id) onData(data)
      }
    }
  } finally {
    await reader.cancel()
  }
}

export default function Tracking({
  order,
  token,
  live,
}: {
  order: Order
  token: string
  live: boolean
}) {
  const [frame, setFrame] = useState<Frame>()
  const [connection, setConnection] = useState("Connecting…")
  const [now, setNow] = useState(Date.now)
  const active = live && !terminal(order)
  useEffect(() => {
    if (!active) return
    const ctrl = new AbortController()
    let timer: number
    async function connect() {
      try {
        await listen(order.id, token, ctrl.signal, (data) => {
          if (!ctrl.signal.aborted) {
            setFrame(data)
            setConnection("Live")
            setNow(Date.now())
          }
        })
      } catch (err) {
        if (ctrl.signal.aborted) return
        const message = err instanceof Error ? err.message : ""
        setFrame(undefined)
        if (["401", "403", "404", "TOKEN_EXPIRED"].includes(message)) {
          setConnection("Sign in again to track this order.")
          return
        }
        setConnection("Reconnecting…")
        timer = window.setTimeout(connect, 2500)
      }
    }
    void connect()
    const tick = window.setInterval(() => setNow(Date.now()), 10000)
    return () => {
      ctrl.abort()
      clearInterval(timer)
      clearInterval(tick)
    }
  }, [order.id, token, active])
  const current = active && frame && frame.version >= order.version ? frame : null
  const data = current ?? order
  const estimate = data.eta_at ? (Date.parse(data.eta_at) - now) / 1000 : data.eta_seconds
  const stages = ["PLACED", "ACCEPTED", "READY", "PICKED_UP", "DELIVERED"]
  const complete = data.status === "DELIVERED" || data.status === "CANCELLED"
  if (data.status === "CANCELLED") {
    const reason = order.cancel_reason
    return (
      <p>
        Cancelled.
        {reason && reason !== "unspecified"
          ? " " + (reason === "unpaid_timeout" ? "Payment timed out." : reason)
          : ""}
      </p>
    )
  }
  return (
    <div className="tracking">
      <ol className="stages" aria-label="Delivery progress">
        {stages.map((s, i) => (
          <li
            key={s}
            data-complete={i <= stages.indexOf(data.status)}
            aria-current={s === data.status ? "step" : undefined}
          >
            <CircleCheck />
            {words(s)}
          </li>
        ))}
      </ol>
      {!complete && (
        <>
          <div className="line">
            <strong className="inline-flex items-center gap-2">
              <Clock3 />
              {estimate == null
                ? "Estimating arrival"
                : estimate <= 0
                  ? "Updating arrival estimate"
                  : "About " + Math.ceil(estimate / 60) + " min"}
            </strong>
            {active && <span className="positive">{connection}</span>}
          </div>
          {data.remaining_m != null && <p>{(data.remaining_m / 1000).toFixed(2)} km remaining</p>}
          {data.batched && (
            <p>Shared trip · {data.stops_before_you ? "One stop before you" : "First drop"}</p>
          )}
          {current?.offline ? (
            <p>Rider offline. Waiting for an update.</p>
          ) : data.stale ? (
            <p>Location is out of date.</p>
          ) : null}
          {live && (
            <Suspense fallback={<Skeleton className="h-52 w-full" />}>
              <RouteMap
                pickup={order.pickup}
                drop={order.drop}
                rider={data.stale || current?.offline ? null : current?.rider}
              />
            </Suspense>
          )}
        </>
      )}
    </div>
  )
}
