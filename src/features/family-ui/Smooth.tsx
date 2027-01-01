import { useEffect } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { frame, cancelFrame, useReducedMotion } from 'motion/react'
import { wheeled } from './travel'
export function Smooth() {
  const still = useReducedMotion()
  useEffect(() => {
    if (still || !wheeled()) return
    const lenis = new Lenis({ prevent: (node) => !!node.closest('dialog,select,textarea') })
    const tick = ({ timestamp }: { timestamp: number }) => {
      lenis.raf(timestamp)
      if (lenis.isScrolling) window.dispatchEvent(new Event('glide'))
    }
    frame.update(tick, true)
    return () => {
      cancelFrame(tick)
      lenis.destroy()
    }
  }, [still])
  return null
}
