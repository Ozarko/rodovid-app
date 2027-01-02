/** Eight steps are a whole number of screen dots on every phone. Between the dots thin threads blur. */
export const dot = (n: number) => Math.floor(n / 8) * 8
/** Where the canvas lies best: the screen is in its middle, and it never hangs over an edge of the page. */
export const berth = (scroll: number, { margin, page, tall }: Record<'margin' | 'page' | 'tall', number>) =>
  dot(Math.max(0, Math.min(scroll - margin, page - tall)))
