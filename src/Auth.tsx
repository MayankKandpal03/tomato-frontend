import { useState, type FormEvent } from "react"
import {
  Dialog,
  DialogHeader,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { Button } from "@/components/ui/button"
import { request, problem, type User, type Session } from "./api"
import Address from "./Address"
import { Choice, Notice, Submit, TextField } from "./shared"

export type Mode = "login" | "register" | "token"
export default function Auth({
  initial,
  close,
  enter,
}: {
  initial: Mode
  close: () => void
  enter: (session: Session) => void
}) {
  const [mode, setMode] = useState(initial)
  const [role, setRole] = useState("customer")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const signup = mode === "register"
  const title = signup ? "Create account" : mode === "token" ? "Use a token" : "Sign in"
  function change(next: Mode) {
    setMode(next)
    setError("")
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setError("")
    setBusy(true)
    try {
      let token = fields.token?.trim()
      if (mode !== "token") {
        const creds = { email: fields.email.trim(), password: fields.password }
        if (signup) {
          const profile: Record<string, unknown> = { ...creds, role, name: fields.name.trim() }
          profile.phone = fields.phone.replace(/[ ()-]/g, "")
          if (role !== "restaurant") profile.age = +fields.age
          if (role !== "rider") profile.address = fields.address.trim()
          if (role === "rider")
            Object.assign(profile, {
              capacity: +fields.capacity,
              vehicle: fields.vehicle,
              max_load_g: Math.round(+fields.weight * 1000),
            })
          if (role === "restaurant")
            Object.assign(profile, {
              owner_name: fields.owner_name,
              cuisine: fields.cuisine,
              description: fields.description,
              opens_at: fields.opens_at,
              closes_at: fields.closes_at,
              lat: +fields.lat,
              lng: +fields.lng,
              avg_prep_minutes: +fields.prep,
            })
          if (role === "customer") {
            if (!fields.lat || !fields.lng) throw new Error("Enter both coordinates for your home.")
            Object.assign(profile, { home_lat: +fields.lat, home_lng: +fields.lng })
          }
          await request("/auth/register", "", profile)
        }
        token = (await request<{ access_token: string }>("/auth/login", "", creds)).access_token
      }
      const user = await request<User>("/auth/me", token)
      enter({ users: [{ ...user, token }] })
    } catch (err) {
      setError(problem(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className={signup ? "profile-dialog" : undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {signup
              ? "Choose what you’ll do on Tomato Live."
              : "Access your orders in this tab. Refreshing signs you out."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <FieldGroup>
              {signup && (
                <>
                  <Choice
                    label="Account type"
                    values={["customer", "restaurant", "rider"]}
                    value={role}
                    choose={setRole}
                  />
                  <TextField
                    name="name"
                    label={role === "restaurant" ? "Restaurant name" : "Name"}
                    required
                    maxLength={120}
                    autoComplete="name"
                  />
                </>
              )}
              {mode === "token" ? (
                <TextField
                  label="Access token"
                  name="token"
                  type="password"
                  required
                  autoComplete="off"
                />
              ) : (
                <>
                  <TextField
                    label="Email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                  />
                  <TextField
                    label="Password"
                    name="password"
                    type="password"
                    minLength={signup ? 8 : 1}
                    placeholder={signup ? "At least 8 characters" : undefined}
                    required
                    maxLength={256}
                    autoComplete={signup ? "new-password" : "current-password"}
                  />
                </>
              )}
              {signup && (
                <div className="pair">
                  <TextField
                    name="phone"
                    label="Phone number"
                    type="tel"
                    autoComplete="tel"
                    pattern="[+]?[0-9]{7,15}"
                    placeholder="+919876543210"
                    required
                  />
                  {role === "restaurant" ? (
                    <TextField name="owner_name" label="Owner’s name" maxLength={120} required />
                  ) : (
                    <TextField name="age" label="Age" type="number" min="1" max="120" required />
                  )}
                </div>
              )}
              {signup &&
                (role === "rider" ? (
                  <>
                    <TextField
                      name="vehicle"
                      label="Vehicle details"
                      placeholder="Scooter, model and registration"
                      required
                      maxLength={120}
                    />
                    <div className="pair">
                      <TextField
                        name="weight"
                        label="Max load (kg)"
                        type="number"
                        min="0.001"
                        max="1000"
                        step="0.001"
                        required
                      />
                      <TextField
                        name="capacity"
                        defaultValue={2}
                        type="number"
                        min={1}
                        max={2}
                        required
                        label="Orders per trip"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <Address key={role} />
                    {role === "restaurant" && (
                      <>
                        <TextField
                          name="description"
                          label="Restaurant description"
                          required
                          maxLength={500}
                        />
                        <TextField name="cuisine" label="Cuisine" required maxLength={120} />
                        <div className="pair">
                          <TextField name="opens_at" type="time" label="Opens at" required />
                          <TextField name="closes_at" type="time" label="Closes at" required />
                        </div>
                        <p>
                          Hours are for display. Add five distinct dishes to start receiving orders
                          at any time.
                        </p>
                        <TextField
                          label="Preparation time in minutes"
                          name="prep"
                          type="number"
                          defaultValue={15}
                          min={1}
                          required
                        />
                      </>
                    )}
                  </>
                ))}
              <Notice text={error} />
              <Submit text={title} busy={busy} />
            </FieldGroup>
          </fieldset>
        </form>
        <div className="actions">
          <Button
            variant="link"
            disabled={busy}
            onClick={() => change(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? "Create account" : "Sign in"}
          </Button>
          {mode !== "token" && (
            <Button variant="ghost" disabled={busy} onClick={() => change("token")}>
              Use a token
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
