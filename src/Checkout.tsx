import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowLeft, Plus, Trash2, LocateFixed } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectValue,
  SelectItem,
  SelectGroup,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"
import { Coordinates, Notice, TextField, Submit } from "./shared"
import {
  money,
  problem,
  request,
  useAction,
  useRead,
  type Item,
  type Order,
  type Point,
  type Quote,
  type Shop,
  type User,
} from "./api"

type Basket = {
  restaurant_id: string
  items: Item[]
  drop?: Point
  address?: string
  note?: string
}
type Confirmation = { basket: Basket; quote: Quote; key: string; restaurant: string }

export function Receipt({ items, quote }: { items: Item[]; quote: Quote }) {
  return (
    <div className="receipt">
      {items.map((item, index) => (
        <div className="line" key={index}>
          <span>
            {item.quantity} × {item.name}
          </span>
          <strong>{money(item.quantity * item.price)}</strong>
        </div>
      ))}
      <div className="line">
        <span>Delivery · {(quote.distance_m / 1000).toFixed(1)} km</span>
        <strong>{money(quote.delivery_fee)}</strong>
      </div>
      {quote.waived_amount > 0 && (
        <p className="positive">You saved {money(quote.waived_amount)} with Plus.</p>
      )}
      <Separator />
      <div className="line total">
        <strong>Total</strong>
        <strong>{money(quote.total)}</strong>
      </div>
    </div>
  )
}

export function Membership({ token }: { token: string }) {
  const [revision, setRevision] = useState(0)
  const [key] = useState(() => crypto.randomUUID())
  const { data, error } = useRead<{ plan: string; expires_at: string; base_fee: number }>(
    "/memberships/me",
    token,
    0,
    revision,
  )
  const { run, busy } = useAction()
  if (!data) return <Notice text={error} />
  return (
    <div className="membership">
      {data.plan === "PLUS" ? (
        <p>Plus · Base fee waived until {new Date(data.expires_at).toLocaleDateString("en-IN")}</p>
      ) : (
        <>
          <p>Waive the {money(data.base_fee)} base fee for 30 days with demo Plus.</p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await request("/memberships/activate", token, {}, key)
                setRevision(revision + 1)
              })
            }
          >
            Activate Plus
          </Button>
        </>
      )}
    </div>
  )
}

export default function Checkout({
  user,
  near,
  shopId,
  cancel,
  created,
}: {
  user: User
  near?: Point
  shopId?: string
  cancel: () => void
  created: (order: Order) => void
}) {
  const { token } = user
  const [shops, setShops] = useState<Shop[]>([])
  const [selected, setSelected] = useState("")
  const [offset, setOffset] = useState(0)
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [lines, setLines] = useState([0])
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const counter = useRef(0)
  const form = useRef<HTMLFormElement>(null)
  const { data: rating } = useRead<{ count: number; average: number }>(
    selected ? "/restaurants/" + selected + "/rating" : null,
    token,
  )
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    async function load() {
      setLoading(true)
      setError("")
      try {
        const page = shopId
          ? [
              await request<Shop>(
                "/restaurants/" + shopId,
                token,
                undefined,
                undefined,
                ctrl.signal,
              ),
            ]
          : await request<Shop[]>(
              "/restaurants?limit=100&offset=" + offset,
              token,
              undefined,
              undefined,
              ctrl.signal,
            )
        if (ctrl.signal.aborted) return
        const available = page.filter((s) => s.is_open)
        setShops((old) => (offset ? [...old, ...available] : available))
        setSelected((old) => old || available[0]?.id || "")
        setMore(!shopId && page.length === 100)
      } catch (err) {
        if (!ctrl.signal.aborted) {
          setError(problem(err))
          setMore(true)
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => ctrl.abort()
  }, [offset, shopId, token, retry])
  function locate() {
    if (!navigator.geolocation)
      return setError("Enter coordinates or use a secure connection to share your location.")
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const values = form.current?.elements
        if (!values || form.current?.querySelector("fieldset:disabled")) return
        for (const [name, value] of [
          ["lat", coords.latitude],
          ["lng", coords.longitude],
        ] as const) {
          const input = values.namedItem(name) as HTMLInputElement
          input.value = value.toFixed(6)
        }
        setError("")
      },
      () => setError("Location unavailable. Enter your coordinates or use your saved home."),
      { timeout: 10000 },
    )
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending || loading) return
    setError("")
    const fields = new FormData(e.currentTarget)
    setPending(true)
    try {
      if (confirmation) {
        const { basket, key, quote } = confirmation
        const order = await request<Order>(
          "/orders",
          token,
          { ...basket, expected_total: quote.total },
          key,
        )
        created(order)
        return
      }
      const field = (name: string) => String(fields.get(name) ?? "").trim()
      const restaurant = shops.find((s) => s.id === selected)
      if (!restaurant) throw new Error("Choose a restaurant that is open.")
      if (!!field("lat") !== !!field("lng")) throw new Error("Enter both delivery coordinates.")
      const items = lines.map((id) => ({
        name: field("item" + id),
        price: Math.round(Number(field("price" + id)) * 100),
        quantity: Number(field("qty" + id)),
      }))
      if (items.some((i) => !i.name || !Number.isSafeInteger(i.price * i.quantity)))
        throw new Error("Check your dish names and prices.")
      // The receipt, delivery address and eventual POST all share this exact snapshot.
      const basket: Basket = {
        restaurant_id: selected,
        items,
        address: field("address") || undefined,
        note: field("note") || undefined,
      }
      if (field("lat")) basket.drop = { lat: +field("lat"), lng: +field("lng") }
      const quote = await request<Quote>("/orders/quote", token, basket)
      setConfirmation({ basket, key: crypto.randomUUID(), quote, restaurant: restaurant.name })
      window.scrollTo(0, 0)
    } catch (err) {
      setError(problem(err))
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="checkout wrap narrow">
      <Button
        variant="ghost"
        disabled={pending}
        onClick={() => {
          if (confirmation) {
            setConfirmation(undefined)
            setError("")
          } else cancel()
        }}
      >
        <ArrowLeft data-icon="inline-start" />
        {confirmation ? "Edit order" : "Orders"}
      </Button>
      <h1>{confirmation ? "Review your order" : "New order"}</h1>
      <form ref={form} onSubmit={submit} className="paper">
        <fieldset hidden={!!confirmation} disabled={pending || !!confirmation}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="shop">Restaurant</FieldLabel>
              {loading && !shops.length ? (
                <Skeleton className="h-11 w-full" />
              ) : shops.length ? (
                <Select
                  value={selected}
                  onValueChange={(id) => {
                    if (id) setSelected(id)
                  }}
                  disabled={pending}
                  items={shops.map((s) => ({
                    value: s.id,
                    label: s.name + " · " + s.avg_prep_minutes + " min",
                  }))}
                >
                  <SelectTrigger id="shop" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {shops.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} · {s.avg_prep_minutes} min · {s.id.slice(0, 6)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              ) : (
                <p>No open restaurants on this page.</p>
              )}
              {rating?.count ? (
                <p>
                  {rating.average.toFixed(1)} / 5 from {rating.count} reviews
                </p>
              ) : null}
              {more && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  onClick={() => (error ? setRetry(retry + 1) : setOffset(offset + 100))}
                >
                  {loading ? "Loading…" : error ? "Retry restaurants" : "More restaurants"}
                </Button>
              )}
            </Field>
            <Separator />
            <div>
              <h2>Your dishes</h2>
              <p>Use the names and prices from the restaurant’s menu.</p>
            </div>
            {lines.map((id) => (
              <div className="item-edit" key={id}>
                <TextField
                  label="Dish name"
                  name={"item" + id}
                  placeholder="Dish name"
                  defaultValue={near && !id ? "Margherita pizza" : ""}
                  required
                  maxLength={120}
                />
                <TextField
                  label="Price in ₹"
                  name={"price" + id}
                  type="number"
                  min=".01"
                  step=".01"
                  defaultValue={near && !id ? 295 : undefined}
                  required
                />
                <TextField
                  label="Qty"
                  name={"qty" + id}
                  type="number"
                  defaultValue={1}
                  min={1}
                  max={99}
                  required
                />
                {lines.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove item"
                    onClick={() => setLines(lines.filter((n) => n !== id))}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              disabled={lines.length === 50}
              onClick={() => setLines([...lines, ++counter.current])}
            >
              <Plus data-icon="inline-start" />
              Add a dish
            </Button>
            <Separator />
            <div>
              <h2>Deliver to</h2>
              <p>
                {near
                  ? "Sample destination for this delivery."
                  : "Leave both coordinates empty to use your saved home."}
              </p>
            </div>
            <Coordinates
              optional
              lat={near ? +(near.lat + 0.006).toFixed(5) : undefined}
              lng={near ? +(near.lng + 0.012).toFixed(5) : undefined}
            />
            {!near && (
              <Button type="button" variant="outline" onClick={locate}>
                <LocateFixed data-icon="inline-start" />
                Use my location
              </Button>
            )}
            <TextField
              label="Street address (optional)"
              name="address"
              maxLength={500}
              autoComplete="street-address"
            />
            <Field>
              <FieldLabel htmlFor="note">Delivery instructions (optional)</FieldLabel>
              <Textarea id="note" name="note" maxLength={500} />
            </Field>
          </FieldGroup>
        </fieldset>
        {confirmation && (
          <>
            <h2>{confirmation.restaurant}</h2>
            <Receipt items={confirmation.basket.items} quote={confirmation.quote} />
            <p>
              Delivery to {confirmation.basket.address}{" "}
              {confirmation.basket.drop
                ? [confirmation.basket.drop.lat, confirmation.basket.drop.lng].join(", ")
                : "Saved home"}
            </p>
            {confirmation.basket.note && <p>{confirmation.basket.note}</p>}
          </>
        )}
        <Notice text={error} />
        {selected && (
          <Submit
            text={
              confirmation ? "Place order · " + money(confirmation.quote.total) : "Review order"
            }
            busy={pending || loading}
          />
        )}
      </form>
    </section>
  )
}
