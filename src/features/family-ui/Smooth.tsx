import { useEffect } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { frame, cancelFrame, useReducedMotion } from 'motion/react'
export function Smooth() {
  const still = useReducedMotion()
  useEffect(() => {
    if (still) return
    const lenis = new Lenis({ prevent: (node) => !!node.closest('dialog,select,textarea') })
    const tick = ({ timestamp }: { timestamp: number }) => {
      lenis.raf(timestamp)
    }
    frame.update(tick, true)
    return () => {
      cancelFrame(tick)
      lenis.destroy()
    }
  }, [still])
  return null
}
