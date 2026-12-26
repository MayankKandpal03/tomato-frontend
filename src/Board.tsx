import { useState } from "react"
import { motion } from "motion/react"
import { ArrowLeft, ArrowRight, ClipboardList, LogOut, Plus, RefreshCw, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Empty, EmptyHeader, EmptyDescription, EmptyTitle, EmptyMedia } from "@/components/ui/empty"
import {
  money,
  request,
  short,
  useAction,
  useRead,
  words,
  type Order,
  type Session,
  type User,
} from "./api"
import { Brand, Choice, Notice } from "./shared"
import { EditAddress } from "./Address"
import Kitchen from "./Kitchen"
import Checkout, { Discovery, Membership } from "./Checkout"
import OrderDetail from "./OrderDetail"
import { Rider, usePresence } from "./Rider"

function Operations({
  token,
  revision,
  show,
}: {
  token: string
  revision: number
  show: (id: string) => void
}) {
  const audit = useRead<Record<string, number>>("/admin/invariants", token, 15000, revision)
  const delays = useRead<{
    counts: Record<string, number>
    examples: { order_id: string; reason: string }[]
  }>("/admin/delays", token, 30000, revision)
  const surge = useRead<{
    enabled: boolean
    zones: { restaurant_id: string; level: string; free_slots: number; waiting: number }[]
  }>("/admin/surge", token, 15000, revision)
  return (
    <section className="paper ops">
      <Notice text={audit.error || delays.error || surge.error} />
      <div>
        <h2>Dispatch checks</h2>
        {Object.entries(audit.data ?? {}).map(([k, v]) => (
          <div key={k} className="line">
            <span>{words(k)}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div>
        <h2>Delay reasons</h2>
        {delays.data && !delays.data.examples.length && <p>No recorded delays.</p>}
        {Object.entries(delays.data?.counts ?? {}).map(([k, v]) => (
          <div className="line" key={k}>
            <span>{words(k)}</span>
            <strong>{v}</strong>
          </div>
        ))}
        {delays.data?.examples.map((o) => (
          <Button variant="link" key={o.order_id} onClick={() => show(o.order_id)}>
            {short(o.order_id)} · {words(o.reason)}
          </Button>
        ))}
      </div>
      <div>
        <h2>Rider demand</h2>
        {surge.data && (
          <p>
            {!surge.data.enabled
              ? "Surge matching is off."
              : !surge.data.zones.length
                ? "No recent activity."
                : "Recent pickups"}
          </p>
        )}
        {surge.data?.zones.map((z) => (
          <p key={z.restaurant_id}>
            {short(z.restaurant_id)} · {words(z.level)} · {z.waiting} waiting · {z.free_slots} free
            slots
          </p>
        ))}
      </div>
    </section>
  )
}

const headings = {
  customer: "Your orders",
  restaurant: "Kitchen queue",
  rider: "Deliveries",
  admin: "Operations",
}
type Page = { items: Order[]; next_cursor: string | null }
function Orders({
  user,
  session,
  presence,
  setUser,
}: {
  user: User
  session: Session
  presence: ReturnType<typeof usePresence>
  setUser: (user: User) => void
}) {
  const { role, token } = user
  const [revision, setRevision] = useState(0)
  const [cursors, setCursors] = useState<string[]>([])
  const [selected, setSelected] = useState("")
  const [checkout, setCheckout] = useState<string | null>(null)
  const [lookup, setLookup] = useState("")
  const { busy, run } = useAction()
  const cursor = cursors.at(-1)
  const page = useRead<Page>(
    "/orders" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""),
    token,
    checkout !== null ? 0 : 5000,
    revision,
  )
  const id = selected || page.data?.items[0]?.id || ""
  const current = useRead<Order>(
    id && checkout === null ? "/orders/" + id : null,
    token,
    4500,
    revision,
  )
  const order = current.data ?? page.data?.items.find((o) => o.id === id)
  function refresh(next?: string) {
    setRevision((v) => v + 1)
    if (next) {
      setSelected(next)
      setCursors([])
    }
  }
  function show(next: string) {
    setSelected(next)
    if (window.innerWidth <= 760) window.scrollTo(0, 0)
  }
  function search() {
    void run(async () => {
      const o = await request<Order>("/orders/" + encodeURIComponent(lookup.trim()), token)
      show(o.id)
      setLookup("")
    })
  }
  if (checkout !== null)
    return (
      <Checkout
        user={user}
        shopId={checkout}
        cancel={() => setCheckout(null)}
        created={(o) => {
          setCheckout(null)
          refresh(o.id)
        }}
      />
    )
  const newOrder = () => {
    setCheckout(session.users.find((u) => u.role === "restaurant")?.id || "")
    window.scrollTo(0, 0)
  }
  return (
    <motion.div
      key={user.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="wrap board"
    >
      <div className="line board-title">
        <h1>{headings[role]}</h1>
        <div className="actions">
          <Button
            variant="outline"
            aria-label="Refresh orders"
            size="icon-lg"
            onClick={() => refresh()}
          >
            <RefreshCw />
          </Button>
          {role === "customer" && !session.near && <EditAddress user={user} saved={setUser} />}
          {role === "customer" && (
            <Button size="lg" onClick={newOrder}>
              <Plus data-icon="inline-start" />
              New order
            </Button>
          )}
        </div>
      </div>
      {role === "customer" && (
        <>
          <Membership token={token} />
          <Discovery
            key={JSON.stringify(user.home)}
            user={user}
            select={(id) => {
              setCheckout(id)
              window.scrollTo(0, 0)
            }}
          />
        </>
      )}
      {role === "restaurant" && <Kitchen user={user} />}
      {role === "admin" && <Operations token={token} revision={revision} show={show} />}
      {role === "rider" && (
        <Rider
          user={user}
          presence={presence}
          near={session.near}
          refresh={refresh}
          revision={revision}
        />
      )}
      <div className="desk" data-selected={!!selected}>
        <div className="inbox">
          <form
            className="lookup actions"
            onSubmit={(e) => {
              e.preventDefault()
              search()
            }}
          >
            <Input
              placeholder="Find by order ID"
              aria-label="Order ID"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              required
            />
            <Button
              aria-label="Find order"
              variant="outline"
              size="icon-lg"
              type="submit"
              disabled={busy}
            >
              <Search />
            </Button>
          </form>
          <Notice text={page.error} />
          {!page.error && !page.data && <Skeleton className="h-40 w-full" />}
          {page.data?.items.map((o) => (
            <button
              type="button"
              className="order-row"
              aria-current={id === o.id}
              key={o.id}
              onClick={() => show(o.id)}
            >
              <span className="line">
                <b>{short(o.id)}</b>
                <Badge variant={id === o.id ? "default" : "secondary"}>{words(o.status)}</Badge>
              </span>
              <strong>{o.items.map((i) => i.name).join(", ")}</strong>
              <span className="line">
                <span>
                  {new Date(o.created_at).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
                {money(o.total)}
              </span>
            </button>
          ))}
          <div className="actions">
            {cursor && (
              <Button
                variant="outline"
                onClick={() => {
                  setCursors(cursors.slice(0, -1))
                  setSelected("")
                }}
              >
                <ArrowLeft data-icon="inline-start" />
                Newer
              </Button>
            )}
            {page.data?.next_cursor && (
              <Button
                variant="outline"
                onClick={() => {
                  setCursors([...cursors, page.data!.next_cursor!])
                  setSelected("")
                }}
              >
                Older orders
                <ArrowRight data-icon="inline-end" />
              </Button>
            )}
          </div>
        </div>
        <div className="sheet">
          {selected && (
            <Button className="mobile-back" variant="ghost" onClick={() => setSelected("")}>
              <ArrowLeft data-icon="inline-start" />
              All orders
            </Button>
          )}
          <Notice text={current.error} />
          {order ? (
            <OrderDetail
              key={order.id}
              order={order}
              user={user}
              refresh={refresh}
              demo={!!session.near}
              mockPayments={!!session.mockPayments}
              move={presence.move}
            />
          ) : page.data && !id ? (
            <Empty className="empty-panel">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ClipboardList />
                </EmptyMedia>
                <EmptyTitle>No orders yet</EmptyTitle>
                <EmptyDescription>
                  {role === "customer"
                    ? "Choose a kitchen and review your delivery fee."
                    : role === "rider"
                      ? "Accepted deliveries will appear here."
                      : "New orders will appear here automatically."}
                </EmptyDescription>
              </EmptyHeader>
              {role === "customer" && (
                <Button onClick={newOrder}>
                  Start an order <ArrowRight data-icon="inline-end" />
                </Button>
              )}
            </Empty>
          ) : (
            !current.error && <Skeleton className="h-64 w-full" />
          )}
        </div>
      </div>
    </motion.div>
  )
}
export default function Board({ session, exit }: { session: Session; exit: () => void }) {
  const [user, setUser] = useState(session.users[0])
  const presence = usePresence(
    session.users.find((u) => u.role === "rider"),
    session.near,
  )
  return (
    <main className="workspace">
      <header className="wrap nav">
        <Brand />
        {session.near ? (
          <Choice
            label="Demo role"
            values={session.users.map((u) => u.role)}
            value={user.role}
            choose={(role) => setUser(session.users.find((u) => u.role === role)!)}
          />
        ) : (
          <span className="identity">
            {user.name} · {words(user.role)}
          </span>
        )}
        <Button variant="outline" onClick={exit}>
          <LogOut data-icon="inline-start" />
          {session.near ? "End demo" : "Sign out"}
        </Button>
      </header>
      {session.near && (
        <div className="demo-banner">
          <b>Practice delivery</b> · {user.name} ·{" "}
          {user.role === "customer"
            ? "Choose dishes, place the order and pay. Share the code only at handoff."
            : user.role === "restaurant"
              ? "Accept a paid order and mark it ready when prepared."
              : "Accept the offer, collect the meal and ask the customer for their code."}
        </div>
      )}
      <Orders key={user.id} user={user} setUser={setUser} session={session} presence={presence} />
    </main>
  )
}
