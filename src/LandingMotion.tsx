import type { RefObject } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { useGSAP } from "@gsap/react"
gsap.registerPlugin(useGSAP, ScrollTrigger)

export default function LandingMotion({ root }: { root: RefObject<HTMLElement | null> }) {
  useGSAP(
    () => {
      gsap.from(".hero-photo img", { scale: 1.08, duration: 1.1, ease: "expo.out" })
      gsap.from(".reveal-word", {
        opacity: 0.1,
        stagger: 0.12,
        scrollTrigger: { trigger: ".reveal", start: "top 88%", end: "bottom 56%", scrub: true },
      })
      gsap.utils.toArray<HTMLElement>(".chapter").forEach((card, i) => {
        if (i)
          gsap.from(card, {
            y: 42,
            scrollTrigger: { trigger: card, start: "top 94%", end: "top 32%", scrub: true },
          })
        if (i < 1)
          gsap.to(card, {
            scale: 0.95,
            scrollTrigger: {
              trigger: ".support-chapter",
              start: "top 90%",
              end: "top 14%",
              scrub: true,
            },
          })
      })
    },
    { scope: root },
  )
  return null
}
