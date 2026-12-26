import { lazy, Suspense, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { MotionConfig } from "motion/react"
import { Toaster } from "@/components/ui/sonner"
import { Skeleton } from "@/components/ui/skeleton"
import { demoSession, useAction, type Session } from "./api"
import type { Mode } from "./Auth"
import Landing from "./Landing"
import "./index.css"

const Auth = lazy(() => import("./Auth"))
const Board = lazy(() => import("./Board"))

function App() {
  const [session, setSession] = useState<Session>()
  const [mode, setMode] = useState<Mode>()
  const [enabled, setEnabled] = useState(false)
  const { busy, run } = useAction()
  useEffect(() => {
    fetch("/openapi.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((schema) => {
        setEnabled(
          !!(schema?.paths?.["/api/demo/orders/{id}/pay"] && schema?.paths?.["/api/demo/session"]),
        )
      })
      .catch(() => setEnabled(false))
  }, [])
  function enter(s?: Session) {
    setMode(undefined)
    setSession(s ? { ...s, mockPayments: enabled } : undefined)
    window.scrollTo(0, 0)
  }
  return (
    <MotionConfig reducedMotion="user">
      {session ? (
        <Suspense fallback={<Skeleton className="h-80 w-full" />}>
          <Board session={session} exit={() => enter()} />
        </Suspense>
      ) : (
        <>
          <Landing
            busy={busy}
            open={setMode}
            demo={enabled ? () => run(async () => enter(await demoSession())) : undefined}
          />
          {mode && (
            <Suspense fallback={<p role="status">Opening sign in…</p>}>
              <Auth initial={mode} enter={enter} close={() => setMode(undefined)} />
            </Suspense>
          )}
        </>
      )}
      <Toaster theme="light" position="top-center" closeButton />
    </MotionConfig>
  )
}
createRoot(document.getElementById("root")!).render(<App />)
