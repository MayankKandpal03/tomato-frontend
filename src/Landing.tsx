import { lazy, Suspense, useState } from "react"
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ArrowUpRight,
  Bike,
  ChefHat,
  CircleCheck,
  MapPinned,
  Pizza,
  ShoppingBag,
  Store,
  Pause,
  Play,
} from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { Button } from "@/components/ui/button"
import { Brand } from "./shared"
import type { Mode } from "./Auth"

const LandingMotion = lazy(() => import("./LandingMotion"))
const roles = [
  [
    "Customers",
    "table",
    "Pick a restaurant, enter your dishes and see the delivery fee before you confirm.",
  ],
  [
    "Restaurants",
    "kitchen",
    "See paid orders in your queue. Mark the food ready to call a nearby rider.",
  ],
  [
    "Riders",
    "rider",
    "Go online when you’re ready to ride. Accept an offer, collect the order and confirm delivery.",
  ],
  [
    "Operations",
    "room",
    "Check for delays, see where riders are needed and send an unanswered offer to the next rider.",
  ],
]
const questions = [
  [
    "Where is my order?",
    "Open an order to see its latest status and arrival estimate. Once a rider is assigned, you can follow their position on the map.",
  ],
  [
    "Why is it late?",
    "Ask about a delay from your order. Tomato checks the kitchen timeline, rider availability and trip progress before answering.",
  ],
  [
    "Can I cancel?",
    "You can cancel before the kitchen accepts. Check the refund amount on the confirmation screen before you decide.",
  ],
]
const steps = [
  ["Order placed", ShoppingBag],
  ["Kitchen accepted", ChefHat],
  ["Ready for pickup", Pizza],
  ["On the way", Bike],
  ["Delivered", CircleCheck],
] as const

export default function Landing({
  open,
  demo,
  busy,
}: {
  open: (m: Mode) => void
  demo?: () => void
  busy: boolean
}) {
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const [panel, setPanel] = useState(0)
  const [slide, setSlide] = useState(0)
  const reduce = useReducedMotion()
  const [paused, setPaused] = useState(false)
  const primary = () => open("register")
  return (
    <main ref={setRoot} className="landing overflow-x-hidden w-full max-w-full">
      {root && !reduce && (
        <Suspense fallback={null}>
          <LandingMotion root={root} />
        </Suspense>
      )}
      <header className="nav wrap">
        <Brand />
        <nav aria-label="Explore">
          <a href="#delivery">How it works</a>
          <a href="#help">Help</a>
        </nav>
        <div className="actions">
          <Button variant="ghost" onClick={() => open("login")}>
            Sign in
          </Button>
          <Button className="nav-register" variant="secondary" onClick={primary}>
            Create account
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        </div>
      </header>
      <section className="hero wrap">
        <div className="hero-copy">
          <h1 className="max-w-5xl">
            Good food.
            <br />
            <em>On the move.</em>
          </h1>
          <p>Order from a local kitchen and follow your food all the way to your door.</p>
          <div className="actions">
            <Button size="lg" onClick={primary}>
              Start an order <ArrowRight data-icon="inline-end" />
            </Button>
            {demo ? (
              <Button size="lg" variant="outline" disabled={busy} onClick={demo}>
                {busy ? "Starting…" : "Try a demo delivery"}
              </Button>
            ) : (
              <a className="text-link" href="#delivery">
                How it works <ArrowUpRight />
              </a>
            )}
          </div>
        </div>
        <div className="hero-photo">
          <img
            src="/images/slice.webp"
            fetchPriority="high"
            alt="A slice of tomato and basil pizza lifted straight from the pan"
          />
        </div>
      </section>
      <div className="ticker">
        <div className="ticker-crop">
          <div className="track" style={{ animationPlayState: paused ? "paused" : "running" }}>
            {[0, 1, 2, 3].map((i) => (
              <div className="run" key={i} aria-hidden={i > 0}>
                {steps.map(([s, Icon]) => (
                  <span key={s}>
                    <Icon />
                    {s}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        {!reduce && (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setPaused(!paused)}
            aria-label={paused ? "Play delivery steps" : "Pause delivery steps"}
          >
            {paused ? <Play /> : <Pause />}
          </Button>
        )}
      </div>
      <section id="delivery" className="wrap section">
        <h2>From kitchen to doorstep.</h2>
        <div
          className="roles grid-flow-dense"
          style={{
            gridTemplateColumns: roles.map((_, i) => (i === panel ? "2.5fr" : "1fr")).join(" "),
          }}
        >
          {roles.map(([title, photo, copy], i) => (
            <button
              type="button"
              className="role group"
              aria-expanded={panel === i}
              key={title}
              onClick={() => setPanel(i)}
              onFocus={() => setPanel(i)}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setPanel(i)
              }}
            >
              <img
                loading="lazy"
                alt=""
                src={"/images/" + photo + ".webp"}
                className="transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <strong>{title}</strong>
              {panel === i && (
                <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                  {copy}
                </motion.span>
              )}
            </button>
          ))}
        </div>
      </section>
      <div className="wrap chapters">
        <section className="chapter feature">
          <div>
            <MapPinned aria-hidden="true" />
            <h2>Follow your food.</h2>
            <p className="reveal">
              {"See when the kitchen accepts, when your rider leaves and how soon to set the table."
                .split(" ")
                .map((word, i) => (
                  <span className="reveal-word" key={i}>
                    {word + " "}
                  </span>
                ))}
            </p>
            <Button variant="outline" onClick={() => open("login")}>
              Track an order <ArrowUpRight data-icon="inline-end" />
            </Button>
          </div>
          <img loading="lazy" alt="A crisp pizza ready to serve" src="/images/basil.webp" />
        </section>
        <section className="chapter support-chapter" id="help">
          <div>
            <div className="portraits" aria-hidden="true">
              {[Store, Bike, ShoppingBag].map((Icon, i) => (
                <span key={i}>
                  <Icon />
                </span>
              ))}
            </div>
            <h2>Order help</h2>
            <div className="actions">
              <Button
                variant="outline"
                size="icon-lg"
                aria-label="Previous question"
                onClick={() => setSlide((slide + questions.length - 1) % questions.length)}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon-lg"
                aria-label="Next question"
                onClick={() => setSlide((slide + 1) % questions.length)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
          <div aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.16 }}
              >
                <h3>{questions[slide][0]}</h3>
                <p>{questions[slide][1]}</p>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>
      </div>
      <footer>
        <div className="wrap">
          <h2>What’s for dinner?</h2>
          <Button size="lg" variant="secondary" onClick={primary}>
            Start an order <ArrowRight data-icon="inline-end" />
          </Button>
          <div className="bottom">
            <Brand />
            <a href="/docs">API docs</a>
            <a href="#help">Order help</a>
          </div>
        </div>
      </footer>
    </main>
  )
}
