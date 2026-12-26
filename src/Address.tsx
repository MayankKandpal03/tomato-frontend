import { useState } from "react"
import { LocateFixed, Search } from "lucide-react"
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from "react-leaflet"
import "leaflet/dist/leaflet.css"
import { Button } from "@/components/ui/button"
import { TextField, Notice } from "./shared"
import { request, useAction, type Point, type User } from "./api"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

function Pin({ point, choose }: { point: Point; choose: (p: Point) => void }) {
  useMapEvents({ click: ({ latlng }) => choose(latlng) })
  return (
    <CircleMarker
      center={point}
      radius={9}
      pathOptions={{ color: "#fff", fillColor: "#c5331e", fillOpacity: 1 }}
    />
  )
}

type Match = { geometry: { coordinates: [number, number] }; properties: Record<string, string> }
export default function Address({ user }: { user?: User } = {}) {
  const [address, setAddress] = useState(user?.address || "")
  const [lat, setLat] = useState(user?.home?.lat.toString() || "")
  const [lng, setLng] = useState(user?.home?.lng.toString() || "")
  const [results, setResults] = useState<Match[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const point =
    lat && lng && Math.abs(+lat) <= 85.05 && Math.abs(+lng) <= 180 ? { lat: +lat, lng: +lng } : null
  function choose(p: Point) {
    setLat(p.lat.toFixed(6))
    setLng(p.lng.toFixed(6))
    setError("")
    setResults([])
  }
  function locate() {
    if (!navigator.geolocation)
      return setError("GPS needs HTTPS or localhost. Search or enter a pin below.")
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false)
        choose({ lat: coords.latitude, lng: coords.longitude })
      },
      () => {
        setBusy(false)
        setError("Allow location in your browser’s site settings, or search the address instead.")
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 },
    )
  }
  async function search() {
    setBusy(true)
    setError("")
    setResults([])
    try {
      const res = await fetch(
        "https://photon.komoot.io/api/?limit=4&q=" + encodeURIComponent(address.trim()),
        { signal: AbortSignal.timeout(9000), referrerPolicy: "no-referrer" },
      )
      if (!res.ok) throw new Error()
      const matches: Match[] = (await res.json()).features
      if (!matches.length) setError("No matches. Try a nearby landmark or use GPS.")
      setResults(matches)
    } catch {
      setError("Address search unavailable. Use GPS or enter the coordinates.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="address-fields">
      <TextField
        name="address"
        label="Complete address"
        placeholder="House, street, city and PIN code"
        autoComplete="street-address"
        required
        minLength={6}
        maxLength={500}
        readOnly={busy}
        value={address}
        onChange={(e) => {
          setAddress(e.target.value)
          setResults([])
        }}
      />
      <div className="actions">
        <Button
          type="button"
          variant="outline"
          disabled={busy || address.trim().length < 3}
          onClick={search}
        >
          <Search />
          Find address
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={locate}>
          <LocateFixed />
          Use my location
        </Button>
      </div>
      <p>
        Find address sends this text to Photon (OpenStreetMap). You can use GPS or a manual pin
        instead.
      </p>
      {busy && <p role="status">Locating…</p>}
      <Notice text={error} />
      {results.map(({ geometry, properties: p }, i) => (
        <button
          className="address-match"
          type="button"
          key={i}
          onClick={() => choose({ lat: geometry.coordinates[1], lng: geometry.coordinates[0] })}
        >
          {[p.name, p.housenumber, p.street, p.district, p.city, p.state, p.postcode, p.country]
            .filter(Boolean)
            .join(", ") || geometry.coordinates.join(", ")}
        </button>
      ))}
      {point && (
        <>
          <MapContainer
            className="address-map"
            key={lat + "," + lng}
            center={point}
            zoom={16}
            scrollWheelZoom={false}
          >
            <TileLayer
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            />
            <Pin point={point} choose={choose} />
          </MapContainer>
          <p>Check the pin for this address. Tap the map to adjust it.</p>
        </>
      )}
      <div className="pair">
        <TextField
          name="lat"
          label="Latitude"
          type="number"
          step="any"
          min={-85.05}
          max={85.05}
          value={lat}
          onChange={(e) => setLat(e.target.value)}
          required
        />
        <TextField
          name="lng"
          label="Longitude"
          type="number"
          step="any"
          min={-180}
          max={180}
          value={lng}
          onChange={(e) => setLng(e.target.value)}
          required
        />
      </div>
    </section>
  )
}

export function EditAddress({ user, saved }: { user: User; saved: (u: User) => void }) {
  const [open, setOpen] = useState(!user.home || !user.address)
  const { run, busy } = useAction()
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Edit address
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delivery address</DialogTitle>
            <DialogDescription>
              Existing orders will still go to their original destination.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              void run(async () => {
                const { lat, lng, address } = await request<Point & { address: string }>(
                  "/auth/address",
                  user.token,
                  {
                    address: data.get("address"),
                    lat: Number(data.get("lat")),
                    lng: Number(data.get("lng")),
                  },
                )
                setOpen(false)
                saved({ ...user, address, home: { lat, lng } })
              })
            }}
          >
            <fieldset disabled={busy}>
              <Address user={user} />
              <Button type="submit" className="mt-4">
                Save address
              </Button>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
