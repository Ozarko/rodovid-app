import { discard } from './branches'
import { keepUp, listen, watchPage, type controller } from './scene'
import type { Woodland } from './woodland'

/** Listens to the window, the page and the canvas for as long as the forest stands. */
export function tend(wood: Woodland, control: ReturnType<typeof controller>) {
  const disconnect = control.connect(wood.change)
  const observer = new IntersectionObserver(([entry]) => {
    wood.visible = !!entry?.isIntersecting
    wood.sync()
  })
  const size = new ResizeObserver(wood.sized)
  size.observe(wood.canvas)
  observer.observe(wood.canvas)
  const stop = new AbortController()
  const { pause, toggle, glide, refresh, preference, sync, depart, flow } = wood
  listen(wood.canvas, { webglcontextlost: wood.context, webglcontextrestored: wood.context }, stop.signal)
  listen(wood.canvas, { 'pause-weave': pause, weave: toggle, depart }, stop.signal)
  listen(wood.motion, { change: preference }, stop.signal)
  listen(document, { visibilitychange: sync }, stop.signal)
  listen(window, keepUp(flow.uniforms.scroll, glide, refresh), stop.signal)
  const page = watchPage(() => { wood.soon(wood.settle) })
  listen(wood.canvas, { reframe: wood.opening.again(wood.reframe) }, stop.signal)
  if (!wood.still() && wood.mode === 'canopy') wood.toggle()
  else wood.opening.tell()
  return () => {
    disconnect()
    stop.abort()
    cancelAnimationFrame(wood.frame)
    for (const watch of [size, page, observer]) watch.disconnect()
    wood.view.anchor?.removeEventListener('lens', wood.refresh)
    wood.raft.dispose()
    wood.flow.dispose()
    discard(wood.gl)
  }
}
