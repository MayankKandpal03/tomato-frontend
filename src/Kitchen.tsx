import { useState, type FormEvent } from "react"
import { Pencil, Plus, Utensils } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { money, request, problem, useRead, type Dish, type User } from "./api"
import { Notice, TextField, Submit } from "./shared"

function DishEditor({ user, dish, saved }: { user: User; dish?: Dish; saved: () => void }) {
  const [error, setError] = useState("")
  const [unit, choose] = useState(dish?.unit || "g")
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    if (busy) return
    setBusy(true)
    setError("")
    try {
      await request("/restaurants/menu" + (dish ? "/" + dish.id : ""), user.token, {
        name: data.name.trim(),
        description: data.description.trim(),
        daily_quantity: +data.stock,
        portion_size: +data.size,
        unit,
        grams_per_piece: unit === "pieces" ? +data.grams : undefined,
        price: Math.round(+data.price * 100),
        available: !!data.available,
      })
      saved()
    } catch (err) {
      setError(problem(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <FieldGroup>
          <TextField
            label="Dish name"
            name="name"
            defaultValue={dish?.name}
            maxLength={120}
            required
          />
          <TextField
            label="Description"
            name="description"
            defaultValue={dish?.description}
            maxLength={500}
            required
          />
          <div className="pair">
            <TextField
              type="number"
              name="stock"
              min="0"
              max="100000"
              label="Daily portions"
              defaultValue={dish?.daily_quantity}
              required
            />
            <TextField
              type="number"
              name="price"
              min="0.01"
              step="0.01"
              max="1000000"
              label="Price in ₹"
              defaultValue={dish ? dish.price / 100 : undefined}
              required
            />
          </div>
          <div className="pair">
            <TextField
              type="number"
              min={unit === "pieces" ? 1 : 0.001}
              max="100000"
              step={unit === "pieces" ? 1 : 0.001}
              name="size"
              label="Portion size"
              defaultValue={dish?.portion_size}
              required
            />
            <label className="units">
              Unit
              <select value={unit} onChange={(e) => choose(e.target.value)}>
                <option value="g">Grams</option>
                <option value="kg">Kilograms</option>
                <option value="ml">Millilitres</option>
                <option value="l">Litres</option>
                <option value="pieces">Pieces</option>
              </select>
            </label>
          </div>
          {unit === "pieces" && (
            <TextField
              type="number"
              name="grams"
              label="Grams per piece"
              min="1"
              max="100000"
              defaultValue={dish?.grams_per_piece}
              required
            />
          )}
          <label className="destination">
            <input type="checkbox" name="available" defaultChecked={dish?.available ?? true} />
            Available for orders
          </label>
          <Notice text={error} />
          <Submit text={dish ? "Save changes" : "Save dish"} busy={busy} />
        </FieldGroup>
      </fieldset>
    </form>
  )
}
export default function Kitchen({ user }: { user: User }) {
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState<Dish>()
  const [rev, setRev] = useState(0)
  const { data, error } = useRead<Dish[]>(
    "/restaurants/" + user.id + "/menu",
    user.token,
    12000,
    rev,
  )
  const count = data?.length ?? 0
  function start(dish?: Dish) {
    setEdit(dish)
    setOpen(true)
  }
  return (
    <section className="paper kitchen-manager">
      <div className="line">
        <div>
          <h3>
            <Utensils />
            {user.name} · {count >= 5 ? "Live" : "Menu setup"}
          </h3>
          {data && (
            <p>
              {count >= 5
                ? "Taking orders all day"
                : count + " of 5 dishes · Add " + (5 - count) + " more to go live"}
            </p>
          )}
        </div>
        <Button onClick={() => start()}>
          <Plus />
          Add dish
        </Button>
      </div>
      <Notice text={error} />
      {!!count && (
        <details open={count < 5}>
          <summary>Manage menu · {count} dishes</summary>
          {data?.map((d) => (
            <div className="dish" key={d.id}>
              <div>
                <b>
                  {d.name} · {money(d.price)}
                </b>
                <p>
                  {d.portion_size} {d.unit} · {d.remaining} of {d.daily_quantity} left ·{" "}
                  {d.orderable ? "Available" : d.available ? "Sold out" : "Paused"}
                </p>
              </div>
              <Button variant="outline" onClick={() => start(d)} aria-label={"Edit " + d.name}>
                <Pencil />
                Edit
              </Button>
            </div>
          ))}
        </details>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{edit ? "Edit dish" : "Add a dish"}</DialogTitle>
            <DialogDescription>
              Stock resets at midnight IST. Daily portions include confirmed sales and payment
              holds.
            </DialogDescription>
          </DialogHeader>
          <DishEditor
            key={edit?.id || "new"}
            user={user}
            dish={edit}
            saved={() => {
              setRev((v) => v + 1)
              setOpen(false)
            }}
          />
        </DialogContent>
      </Dialog>
    </section>
  )
}
