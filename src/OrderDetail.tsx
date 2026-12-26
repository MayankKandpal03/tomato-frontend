import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import { MessageCircle, Send, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog"
import { Choice, Notice } from "./shared"
import {
  request,
  useAction,
  useRead,
  words,
  money,
  short,
  type Order,
  type User,
  type Point,
} from "./api"
import Tracking from "./Tracking"
import { Receipt } from "./Checkout"

function Support({ user, id }: { user: User; id: string }) {
  const [question, setQuestion] = useState("")
  const [reply, setReply] = useState<{
    answer: string
    status: string
    fallback: boolean
    tools_used: string[]
  }>()
  const { busy, run } = useAction()
  function ask(text: string) {
    void run(async () => {
      setReply(undefined)
      setQuestion(text)
      setReply(await request("/support/ask", user.token, { question: text, order_id: id }))
    })
  }
  return (
    <section className="support">
      <h3>
        <MessageCircle />
        Order support
      </h3>
      <div className="actions">
        {["Where is my order?", "Why is it late?"].map((q) => (
          <Button key={q} disabled={busy} size="sm" variant="outline" onClick={() => ask(q)}>
            {q}
          </Button>
        ))}
      </div>
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault()
          ask(question)
        }}
      >
        <Input
          required
          maxLength={1000}
          placeholder="Ask about this order"
          aria-label="Support question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <Button
          disabled={busy || !question.trim()}
          type="submit"
          aria-label="Send question"
          size="icon"
        >
          <Send />
        </Button>
      </form>
      <div aria-live="polite">
        {busy
          ? "Checking order…"
          : reply && (
              <>
                <p>{reply.answer}</p>
                {reply.tools_used.length > 0 && (
                  <small>
                    {reply.fallback ? "Local order lookup" : "AI-assisted order lookup"}
                  </small>
                )}
              </>
            )}
      </div>
    </section>
  )
}

type Review = { kind: string; stars: number; comment: string | null }
function Reviews({ user, id }: { user: User; id: string }) {
  const [rev, setRev] = useState(0)
  const path = "/orders/" + id + "/reviews"
  const { data, error } = useRead<Review[]>(path, user.token, 0, rev)
  const [stars, setStars] = useState("5")
  const [kind, choose] = useState("restaurant")
  const { busy, run } = useAction()
  const remaining = ["restaurant", "rider"].filter((k) => !data?.some((r) => r.kind === k))
  const target = remaining.includes(kind) ? kind : remaining[0]
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const comment = new FormData(form).get("comment")
    void run(async () => {
      await request(path, user.token, { kind: target, stars: +stars, comment: comment || null })
      form.reset()
      setStars("5")
      setRev(rev + 1)
      toast.success("Review received")
    })
  }
  return (
    <section className="support">
      <h3>
        <Star />
        Delivery reviews
      </h3>
      <Notice text={error} />
      {data?.map((r) => (
        <p key={r.kind}>
          {words(r.kind)} · {r.stars} / 5 {r.comment}
        </p>
      ))}
      {data && user.role === "customer" && target && (
        <form onSubmit={submit}>
          <FieldGroup>
            {remaining.length === 2 ? (
              <Choice label="Review for" values={remaining} value={target} choose={choose} />
            ) : (
              <p>Rate your {target}</p>
            )}
            <Choice
              label="Stars out of five"
              values={["1", "2", "3", "4", "5"]}
              value={stars}
              choose={setStars}
            />
            <Field>
              <FieldLabel htmlFor="comment">Comment (optional)</FieldLabel>
              <Textarea name="comment" maxLength={500} id="comment" />
            </Field>
            <Button type="submit" disabled={busy}>
              Review {target}
            </Button>
          </FieldGroup>
        </form>
      )}
    </section>
  )
}

type Props = {
  user: User
  order: Order
  refresh: () => void
  demo: boolean
  mockPayments: boolean
  move: (p: Point) => void
}
export default function OrderDetail({ user, order, refresh, demo, mockPayments, move }: Props) {
  const { token, role } = user
  const { status, id, payment_status: payment } = order
  const path = "/orders/" + id
  const [pin, setPin] = useState("")
  const delivery = useRead<{ otp: string | null; expires_in: number }>(
    role === "customer" && status === "PICKED_UP" ? path + "/otp" : null,
    token,
    2500,
  )
  const [cancel, setCancel] = useState(false)
  const [reason, setReason] = useState("")
  const { data: policy, error } = useRead<{
    allowed: boolean
    fee: number
    refundable_amount: number
  }>(cancel ? path + "/cancellation-policy" : null, token)
  const { run, busy } = useAction()
  function action(url: string, body: unknown, label: string) {
    void run(async () => {
      try {
        await request(url, token, body)
        setCancel(false)
        toast.success(label)
        if (role === "rider" && demo) move(status === "READY" ? order.drop : order.pickup)
      } finally {
        refresh()
      }
    })
  }
  const kitchen = role === "restaurant" || role === "admin"
  const riding = role === "rider" || role === "admin"
  const tracking = role === "customer" || role === "admin"
  const mayCancel =
    (role === "customer" && status === "PLACED") ||
    (kitchen && ["PLACED", "ACCEPTED", "READY"].includes(status))
  const next =
    kitchen && status === "PLACED" && payment === "PAID"
      ? ["ACCEPTED", "Accept order"]
      : kitchen && status === "ACCEPTED"
        ? ["READY", "Mark ready"]
        : riding && status === "READY" && order.rider_id
          ? ["PICKED_UP", "Pick up"]
          : role === "rider" && status === "PICKED_UP"
            ? ["DELIVERED", "Mark delivered"]
            : null
  return (
    <article className="paper detail">
      <div className="line">
        <h2>Order {short(id)}</h2>
        <Badge variant="secondary">{words(status)}</Badge>
      </div>
      <span className="id">{id}</span>
      <Tracking order={order} live={tracking} token={token} />
      <div className="line">
        <h3>Payment</h3>
        <strong>
          {status === "CANCELLED" && payment === "PENDING"
            ? "No payment collected"
            : words(payment)}
        </strong>
      </div>
      {payment === "PENDING" && status === "PLACED" && (
        <p>
          Waiting for payment.{" "}
          {order.payment_expires_at &&
            "Portions held until " + new Date(order.payment_expires_at).toLocaleTimeString() + "."}
        </p>
      )}
      {payment === "PAID" && !order.rider_id && <p>Finding a nearby rider.</p>}
      {role === "rider" && ["ACCEPTED", "PLACED"].includes(status) && (
        <p>Head to the kitchen. Pickup unlocks when the food is ready.</p>
      )}
      {status === "DELIVERED" && order.delivered_at && (
        <p role="status">Delivered {new Date(order.delivered_at).toLocaleString()}</p>
      )}
      {status === "PICKED_UP" && role === "customer" && (
        <div className="handover" aria-live="polite">
          <b>Out for delivery</b>
          <Notice text={delivery.error} />
          {delivery.data?.otp ? (
            <>
              <p>Share this code after receiving your food.</p>
              <strong aria-label="Delivery OTP">{delivery.data.otp}</strong>
              <p>
                Expires in {Math.ceil(delivery.data.expires_in / 60)} min. A new code appears while
                your rider is nearby.
              </p>
            </>
          ) : (
            <p>Your delivery code appears when the rider is within 1 km.</p>
          )}
        </div>
      )}
      {status === "PICKED_UP" && role === "rider" && (
        <label className="handover">
          Delivery OTP
          <Input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="Six digits from customer"
          />
          {demo && <p>Switch to Customer to see the code once the simulated rider arrives.</p>}
        </label>
      )}
      {order.rider_id && <p>Rider {short(order.rider_id)}</p>}
      <div className="actions">
        {mockPayments && role === "customer" && payment === "PENDING" && status === "PLACED" && (
          <Button
            disabled={busy}
            onClick={() => action("/demo" + path + "/pay", {}, "Demo payment confirmed")}
          >
            Pay in demo
          </Button>
        )}
        {next && (
          <Button
            disabled={busy || (next[0] === "DELIVERED" && pin.length !== 6)}
            onClick={() =>
              action(
                path + "/status",
                { status: next[0], otp: next[0] === "DELIVERED" ? pin : undefined },
                words(next[0]),
              )
            }
          >
            {next[1]}
          </Button>
        )}
        {role === "admin" && status === "READY" && !order.rider_id && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => action("/admin" + path + "/reassign", {}, "Offer released")}
          >
            Replace pending offer
          </Button>
        )}
        {mayCancel && (
          <Button variant="ghost" disabled={busy} onClick={() => setCancel(true)}>
            Cancel order
          </Button>
        )}
      </div>
      <Dialog open={cancel} onOpenChange={setCancel}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this order?</DialogTitle>
            <DialogDescription>
              Order {short(id)} · {money(order.total)}
            </DialogDescription>
          </DialogHeader>
          <Notice text={error} />
          {policy?.allowed ? (
            <>
              <p>
                Fee {money(policy.fee)} · Refund {money(policy.refundable_amount)}
              </p>
              <Field>
                <FieldLabel htmlFor="reason">Reason (optional)</FieldLabel>
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                />
              </Field>
            </>
          ) : (
            !error && <p>{policy ? "Cancellation is no longer available." : "Checking refund…"}</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancel(false)}>
              Keep order
            </Button>
            <Button
              variant="destructive"
              disabled={busy || !policy?.allowed}
              onClick={() =>
                action(
                  path + "/status",
                  { status: "CANCELLED", reason: reason || null },
                  "Order cancelled",
                )
              }
            >
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Receipt items={order.items} quote={order} />
      <div>
        <p>
          Kitchen {order.pickup_address || short(order.restaurant_id)} · {order.pickup.lat},{" "}
          {order.pickup.lng}
        </p>
        <p>
          Drop · {order.address} {order.drop.lat}, {order.drop.lng}
        </p>
        {order.note && <p>Note · {order.note}</p>}
      </div>
      {tracking && <Support user={user} id={id} />}
      {status === "DELIVERED" && <Reviews user={user} id={id} />}
    </article>
  )
}
