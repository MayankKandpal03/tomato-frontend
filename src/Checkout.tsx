import { useState } from "react"
import { ArrowLeft, MapPin, Minus, Plus, ShoppingBag, Utensils } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Notice } from "./shared"
import {
  money,
  problem,
  request,
  useAction,
  useRead,
  type Dish,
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
      {quote.load_g > 0 && <p>Food load · {quote.load_g} g</p>}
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
  const { data, error } = useRead<{
    plan: string
    expires_at: string
    base_fee: number
    price: number
  }>("/memberships/me", token, 0, revision)
  const { run, busy } = useAction()
  if (!data) return <Notice text={error} />
  return (
    <div className="membership">
      {data.plan === "PLUS" ? (
        <p>Plus · Base fee waived until {new Date(data.expires_at).toLocaleDateString("en-IN")}</p>
      ) : (
        <>
          <p>Plus · Free up to 5 km for 30 days. Beyond that, ₹10 per started km.</p>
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
            Buy Plus · {money(data.price)} (mock)
          </Button>
        </>
      )}
    </div>
  )
}

export function Discovery({ user, select }: { user: User; select: (id: string) => void }) {
  const [offset, setOffset] = useState(0)
  const { data, error } = useRead<Shop[]>(
    "/restaurants?limit=100&offset=" + offset,
    user.token,
    30000,
  )
  const kitchens = data?.filter((s) => s.is_open)
  return (
    <section className="discovery">
      <div className="line">
        <h2>Nearby kitchens</h2>
        <span>Within 18 km</span>
      </div>
      <p className="destination">
        <MapPin size={17} />
        {user.address || "Saved delivery address"}
      </p>
      <Notice text={error} />
      {!data && !error && <Skeleton className="h-24 w-full" />}
      <div className="kitchen-list">
        {kitchens?.map((shop) => (
          <button type="button" key={shop.id} onClick={() => select(shop.id)}>
            <span className="kitchen-symbol">
              <Utensils size={19} />
            </span>
            <span>
              <b>{shop.name}</b>
              <small>
                {shop.cuisine} · {(shop.distance_m / 1000).toFixed(1)} km · {shop.avg_prep_minutes}{" "}
                min prep
              </small>
            </span>
          </button>
        ))}
      </div>
      {kitchens?.length === 0 && (
        <p>No live kitchens here yet. A kitchen appears once it has five dishes.</p>
      )}
      <div className="actions">
        {offset > 0 && (
          <Button variant="outline" onClick={() => setOffset(offset - 100)}>
            Previous restaurants
          </Button>
        )}
        {data?.length === 100 && (
          <Button variant="outline" onClick={() => setOffset(offset + 100)}>
            More restaurants
          </Button>
        )}
      </div>
    </section>
  )
}

export default function Checkout({
  user,
  shopId,
  cancel,
  created,
}: {
  user: User
  shopId: string
  cancel: () => void
  created: (o: Order) => void
}) {
  const [selected, choose] = useState(shopId)
  const { token } = user
  const [quantities, update] = useState<Record<string, number>>({})
  const [note, setNote] = useState("")
  const [confirmation, review] = useState<Confirmation>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [rev, refresh] = useState(0)
  const shopPath = selected ? "/restaurants/" + selected : null
  const shop = useRead<Shop>(shopPath, token)
  const rating = useRead<{ count: number; average: number }>(
    shopPath ? shopPath + "/rating" : null,
    token,
  )
  const menu = useRead<Dish[]>(
    shopPath ? shopPath + "/menu" : null,
    token,
    confirmation ? 0 : 12000,
    rev,
  )
  const items = (menu.data || [])
    .filter((d) => quantities[d.id] > 0)
    .map((d) => ({ dish_id: d.id, name: d.name, quantity: quantities[d.id], price: d.price }))
  const subtotal = items.reduce((n, item) => n + item.price * item.quantity, 0)
  const invalid = menu.data?.some(
    (d) => quantities[d.id] > 0 && (!d.orderable || quantities[d.id] > d.remaining),
  )
  function changeShop(id: string) {
    choose(id)
    update({})
    setNote("")
    setError("")
    window.scrollTo(0, 0)
  }
  async function submit() {
    if (pending || !shop.data) return
    setPending(true)
    setError("")
    try {
      if (confirmation) {
        const { basket, key, quote } = confirmation
        created(
          await request<Order>("/orders", token, { ...basket, expected_total: quote.total }, key),
        )
      } else {
        const basket = {
          restaurant_id: selected,
          items,
          address: user.address,
          drop: user.home,
          note: note.trim() || undefined,
        }
        const quote = await request<Quote>("/orders/quote", token, basket)
        review({ basket, quote, key: crypto.randomUUID(), restaurant: shop.data.name })
        window.scrollTo(0, 0)
      }
    } catch (e) {
      setError(problem(e))
      if (!confirmation) refresh((v) => v + 1)
    } finally {
      setPending(false)
    }
  }
  if (confirmation)
    return (
      <section className="wrap narrow checkout">
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => {
            review(undefined)
            setError("")
            refresh((v) => v + 1)
          }}
        >
          <ArrowLeft />
          Edit cart
        </Button>
        <h1>Review order</h1>
        <article className="paper">
          <h2>{confirmation.restaurant}</h2>
          <p className="destination">
            <MapPin size={17} />
            {user.address}
          </p>
          <Receipt items={confirmation.basket.items} quote={confirmation.quote} />
          {confirmation.basket.note && <p>Kitchen note · {confirmation.basket.note}</p>}
          <p>Placing this order holds your portions for 15 minutes. Pay before the hold expires.</p>
          <Notice text={error} />
          <Button size="lg" disabled={pending} onClick={submit}>
            Place order · {money(confirmation.quote.total)}
          </Button>
        </article>
      </section>
    )
  return (
    <div className="wrap board checkout">
      <Button
        variant="ghost"
        disabled={pending}
        onClick={() => (selected ? changeShop("") : cancel())}
      >
        <ArrowLeft />
        {selected ? "All kitchens" : "Your orders"}
      </Button>
      {!selected ? (
        <Discovery user={user} select={changeShop} />
      ) : (
        <>
          <Notice text={shop.error || menu.error} />
          {shop.data && (
            <header className="menu-heading">
              <p>
                {shop.data.cuisine} · {(shop.data.distance_m / 1000).toFixed(1)} km ·{" "}
                {shop.data.avg_prep_minutes} min prep{" "}
                {rating.data?.count ? " · ★ " + rating.data.average : ""}
              </p>
              <h1>{shop.data.name}</h1>
              <p>{shop.data.description}</p>
              <small>
                Listed hours {shop.data.opens_at} – {shop.data.closes_at} · Taking orders all day
              </small>
            </header>
          )}
          <div className="market">
            <section className="paper dishes">
              <h2>Today’s menu</h2>
              {!menu.data && !menu.error && <Skeleton className="h-56" />}
              {menu.data?.map((d) => {
                const qty = quantities[d.id] || 0
                const set = (n: number) => update((old) => ({ ...old, [d.id]: n }))
                return (
                  <div className="dish" key={d.id}>
                    <div>
                      <h3>{d.name}</h3>
                      <p>{d.description}</p>
                      <small>
                        {d.portion_size} {d.unit} ·{" "}
                        {d.orderable
                          ? d.remaining + " left"
                          : d.available
                            ? "Sold out"
                            : "Unavailable"}
                      </small>
                    </div>
                    <div className="dish-action">
                      <strong>{money(d.price)}</strong>
                      {qty ? (
                        <div className="quantity">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={pending}
                            aria-label={"Remove " + d.name}
                            onClick={() => set(qty - 1)}
                          >
                            <Minus />
                          </Button>
                          <b>{qty}</b>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={"Add another " + d.name}
                            disabled={pending || !d.orderable || qty >= Math.min(99, d.remaining)}
                            onClick={() => set(qty + 1)}
                          >
                            <Plus />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          disabled={pending || !d.orderable}
                          aria-label={"Add " + d.name}
                          onClick={() => set(1)}
                        >
                          Add <Plus />
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </section>
            <aside className="paper cart">
              <h2 className="destination">
                <ShoppingBag />
                Your cart
              </h2>
              <p className="destination">
                <MapPin size={17} />
                {user.address}
              </p>
              {!items.length && <p>Add dishes from the menu to start your order.</p>}
              {items.map((i) => (
                <div className="line" key={i.dish_id}>
                  <b>
                    {i.quantity} × {i.name}
                  </b>
                  <span>{money(i.quantity * i.price)}</span>
                </div>
              ))}
              <label>
                Special instructions
                <Textarea
                  className="mt-2"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={pending}
                  placeholder="For example, less spicy"
                />
              </label>
              <div className="line">
                <strong>Food subtotal</strong>
                <strong>{money(subtotal)}</strong>
              </div>
              <p>Delivery and Plus savings appear at review.</p>
              <Notice
                text={
                  invalid
                    ? "Stock changed. Reduce the quantities to match today’s availability."
                    : error
                }
              />
              <Button disabled={pending || invalid || !items.length || !shop.data} onClick={submit}>
                {pending ? "Checking…" : "Review order"}
              </Button>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
