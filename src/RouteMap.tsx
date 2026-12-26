import { useEffect, useState } from "react"
import { MapContainer, CircleMarker, TileLayer, Tooltip, useMap } from "react-leaflet"
import { latLngBounds } from "leaflet"
import "leaflet/dist/leaflet.css"
import type { Point } from "./api"

function Bounds({ points }: { points: Point[] }) {
  const map = useMap()
  const key = points.map((p) => [p.lat, p.lng].join(",")).join(";")
  useEffect(() => {
    map.invalidateSize()
    map.fitBounds(latLngBounds(points), { padding: [34, 34], maxZoom: 16, animate: false })
  }, [map, key])
  return null
}
export default function RouteMap({
  pickup,
  drop,
  rider,
}: {
  pickup: Point
  drop: Point
  rider?: Point | null
}) {
  const [failed, setFailed] = useState(false)
  const stops = [
    { name: "Kitchen", point: pickup, color: "#212b25" },
    { name: "Door", point: drop, color: "#147459" },
  ]
  if (rider) stops.push({ name: "Rider", point: rider, color: "#c5331e" })
  return (
    <div className="route-map">
      <MapContainer center={pickup} zoom={13} scrollWheelZoom={false} attributionControl>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          eventHandlers={{ tileerror: () => setFailed(true), tileload: () => setFailed(false) }}
        />
        <Bounds points={stops.map((s) => s.point)} />
        {stops.map(({ name, point, color }) => (
          <CircleMarker
            key={name}
            center={point}
            radius={9}
            pathOptions={{ color: "#fff", weight: 3, fillColor: color, fillOpacity: 1 }}
          >
            <Tooltip>{name}</Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
      {failed && <p>Map tiles unavailable. Coordinates are shown below.</p>}
      <div className="legend">
        {stops.map((s) => (
          <span key={s.name}>
            <i style={{ backgroundColor: s.color }} />
            {s.name} {failed && s.point.lat.toFixed(5) + ", " + s.point.lng.toFixed(5)}
          </span>
        ))}
      </div>
    </div>
  )
}
