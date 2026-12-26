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
import { Choice, Coordinates, Notice, Submit, TextField } from "./shared"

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
          if (role === "rider") profile.capacity = +fields.capacity
          if (role === "restaurant")
            Object.assign(profile, {
              lat: +fields.lat,
              lng: +fields.lng,
              avg_prep_minutes: +fields.prep,
            })
          if (role === "customer" && (fields.lat || fields.lng)) {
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
      <DialogContent>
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
              {signup &&
                (role === "rider" ? (
                  <TextField
                    name="capacity"
                    defaultValue={2}
                    type="number"
                    min={1}
                    max={5}
                    required
                    label="Orders per trip"
                  />
                ) : (
                  <>
                    <p>{role === "customer" ? "Home location (optional)" : "Pickup location"}</p>
                    <Coordinates optional={role === "customer"} />
                    {role === "restaurant" && (
                      <TextField
                        label="Preparation time in minutes"
                        name="prep"
                        type="number"
                        defaultValue={15}
                        min={1}
                        required
                      />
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
