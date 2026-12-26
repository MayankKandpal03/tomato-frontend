import { useEffect, useRef, useState } from "react"
import { Bike, Radio, Satellite } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { auth, problem, request, short, useAction, useRead, type User, type Point } from "./api"
import { Notice } from "./shared"

export function usePresence(rider?: User, near?: Point) {
  const [sharing, setSharing] = useState(!!near)
  const [status, setStatus] = useState("Offline")
  const [error, setError] = useState("")
  const sample = useRef(near)
  const pending = useRef(Promise.resolve())
  const online = status === "Online"
  useEffect(() => {
    if (!rider || !sharing) return
    const actor = rider
    let stopped = false
    let inFlight = false
    let watch: number | undefined
    setStatus("Connecting…")
    setError("")
    function ping() {
      if (stopped || !sample.current || inFlight) return
      inFlight = true
      pending.current = pending.current.then(async () => {
        if (stopped) return
        try {
          await request(
            "/riders/" + actor.id + "/location",
            actor.token,
            sample.current,
            undefined,
            AbortSignal.timeout(7000),
          )
          if (!stopped) {
            setStatus("Online")
            setError("")
          }
        } catch (e) {
          if (!stopped) {
            setStatus("Reconnecting…")
            setError(problem(e))
          }
        } finally {
          inFlight = false
        }
      })
    }
    function stop() {
      if (stopped) return
      stopped = true
      clearInterval(timer)
      if (watch !== undefined) navigator.geolocation.clearWatch(watch)
      // Queue sign-off after any pending ping so it cannot make the rider online again.
      pending.current = pending.current.then(async () => {
        try {
          const response = await fetch("/api/riders/" + actor.id + "/offline", {
            method: "POST",
            headers: auth(actor.token),
            keepalive: true,
            signal: AbortSignal.timeout(7000),
          })
          if (!response.ok) throw new Error()
        } catch {
          toast.error("Could not confirm sign-off. Offers will stop after 60 seconds of silence.")
        }
      })
      setStatus("Offline")
      setSharing(false)
    }
    const timer = window.setInterval(ping, 5000)
    window.addEventListener("pagehide", stop)
    if (near) ping()
    else if (navigator.geolocation) {
      watch = navigator.geolocation.watchPosition(
        ({ coords }) => {
          if (stopped) return
          const first = !sample.current
          sample.current = { lat: coords.latitude, lng: coords.longitude }
          if (first) ping()
        },
        () => {
          if (!stopped) {
            setError("Location unavailable. Allow GPS access and go online again.")
            stop()
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
      )
    } else {
      setError("Location sharing requires a secure browser.")
      stop()
    }
    return () => {
      window.removeEventListener("pagehide", stop)
      stop()
    }
  }, [rider, near, sharing])
  function toggle() {
    if (!near) sample.current = undefined
    setSharing(!sharing)
  }
  function move(point: Point) {
    if (near) sample.current = point
  }
  return { sharing, online, status, error, toggle, move }
}
type Offer = {
  offer_id: string
  order_id: string
  pickup: Point
  drop: Point
  distance_m: number
  load_g: number
  expires_at: string
}
export function Rider({
  user,
  presence,
  near,
  revision,
  refresh,
}: {
  user: User
  presence: ReturnType<typeof usePresence>
  near?: Point
  revision: number
  refresh: (id?: string) => void
}) {
  const url = "/riders/" + user.id
  const profile = useRead<User>("/auth/me", user.token, 5000, revision)
  const { data, error } = useRead<Offer[]>(
    presence.sharing ? url + "/offers/details" : null,
    user.token,
    2000,
    revision,
  )
  const rating = useRead<{ count: number; average: number }>(
    url + "/rating",
    user.token,
    0,
    revision,
  )
  const { busy, run } = useAction()
  function respond(item: Offer, action: string) {
    void run(async () => {
      try {
        await request(url + "/offers/" + item.offer_id + "/" + action, user.token, {})
        toast.success(action === "accept" ? "Delivery assigned" : "Offer declined")
        refresh(action === "accept" ? item.order_id : undefined)
      } catch (e) {
        refresh()
        throw e
      }
    })
  }
  return (
    <section className="paper presence">
      <div className="line">
        <div>
          <h2 className="inline-flex items-center gap-2">
            <Radio />
            {presence.status}
          </h2>
          <p>
            {near
              ? "Demo coordinates only."
              : presence.sharing
                ? "Sharing GPS every five seconds."
                : "Share your location to receive offers."}{" "}
            {rating.data?.count
              ? rating.data.average + " / 5 from " + rating.data.count + " reviews"
              : null}
          </p>
        </div>
        <Button onClick={presence.toggle} variant={presence.sharing ? "outline" : "default"}>
          <Satellite data-icon="inline-start" />
          {presence.sharing ? "Go offline" : "Go online"}
        </Button>
      </div>
      {profile.data?.max_load_g && (
        <p>
          {profile.data.active_orders} active · {profile.data.reserved_slots} reserved ·{" "}
          {profile.data.load_g} / {profile.data.max_load_g} g in use
        </p>
      )}
      <Notice text={presence.error || error || rating.error || profile.error} />
      {presence.online && !data?.length && <p>Waiting for nearby offers.</p>}
      {data?.map((item) => (
        <div className="offer line" key={item.offer_id}>
          <div>
            <Badge>
              <Bike />
              New offer
            </Badge>
            <strong> {short(item.order_id)}</strong>
            <p>
              {(item.distance_m / 1000).toFixed(1)} km · {item.load_g} g · Respond by{" "}
              {new Date(item.expires_at).toLocaleTimeString()}
            </p>
            <p>
              Pickup · {item.pickup.lat.toFixed(5)}, {item.pickup.lng.toFixed(5)}
            </p>
            <p>
              Drop · {item.drop.lat.toFixed(5)}, {item.drop.lng.toFixed(5)}
            </p>
          </div>
          <div className="actions">
            <Button variant="outline" disabled={busy} onClick={() => respond(item, "decline")}>
              Decline
            </Button>
            <Button disabled={busy || !presence.online} onClick={() => respond(item, "accept")}>
              Accept offer
            </Button>
          </div>
        </div>
      ))}
    </section>
  )
}
