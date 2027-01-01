/** Raises both wings, from folded at 0 to high at 1. */
export function spread(far: Element | null, wing: Element | null, lift: number) {
  far?.setAttribute('transform', `scale(1 ${String(lift * 0.8)})`)
  wing?.setAttribute('transform', `rotate(${String(-66 * lift)}) scale(1 ${String(1 + 0.35 * Math.abs(lift))})`)
}
