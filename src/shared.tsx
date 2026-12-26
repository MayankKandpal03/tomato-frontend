import { useId, type ComponentProps } from "react"
import { AlertCircle, ArrowRight } from "lucide-react"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { words } from "./api"

export function Brand() {
  return (
    <a className="brand" href="/" aria-label="Tomato Live home">
      <img alt="" width="38" height="38" src="/tomato.svg" />
      tomato<span>live</span>
    </a>
  )
}
export function Notice({ text }: { text?: string }) {
  return text ? (
    <Alert variant="destructive" role="alert">
      <AlertCircle />
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  ) : null
}
export function TextField({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} {...props} />
    </Field>
  )
}
export function Coordinates({
  optional = false,
  lat,
  lng,
}: {
  optional?: boolean
  lat?: number
  lng?: number
}) {
  return (
    <div className="pair">
      <TextField
        name="lat"
        label="Latitude"
        type="number"
        min="-85.05"
        max="85.05"
        step="any"
        defaultValue={lat}
        required={!optional}
      />
      <TextField
        name="lng"
        label="Longitude"
        type="number"
        min="-180"
        max="180"
        step="any"
        defaultValue={lng}
        required={!optional}
      />
    </div>
  )
}
export function Choice({
  values,
  value,
  choose,
  label,
}: {
  values: string[]
  value: string
  choose: (s: string) => void
  label: string
}) {
  return (
    <ToggleGroup
      aria-label={label}
      className="choices"
      variant="outline"
      value={[value]}
      onValueChange={(next) => {
        if (next[0]) choose(next[0])
      }}
    >
      {values.map((v) => (
        <ToggleGroupItem key={v} value={v}>
          {words(v)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
export function Submit({ text, busy }: { text: string; busy: boolean }) {
  return (
    <Button size="lg" type="submit" disabled={busy}>
      {busy ? "Please wait…" : text}
      <ArrowRight data-icon="inline-end" />
    </Button>
  )
}
