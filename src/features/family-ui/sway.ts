type Spot = readonly [number, number]
export type Arm = readonly [number, number, number, number]
/** How a thread moves in the air. Threads without it stand still, as thick boughs do. */
export interface Sway {
  /** For every point: how far one radian of its twig and one radian of its own leaf would carry it. */
  arms: Arm[]
  /** Every twig and every leaf has a rhythm of its own, so no wave runs across the tree. */
  seeds: readonly [twig: number, leaf: number]
}
export interface Hinge {
  pivot: Spot
  /** The distance at which a twig bends fully. Near the pivot it is stiff. */
  reach: number
  seed: number
}
export function swayOf(points: Spot[], { pivot, reach, seed }: Hinge, leaf?: Spot): Sway {
  const arms = points.map(([x, y]): Arm => {
    const [dx, dy] = [x - pivot[0], y - pivot[1]]
    const bend = Math.min(1, Math.hypot(dx, dy) / reach)
    return [-dy * bend, dx * bend, leaf ? leaf[1] - y : 0, leaf ? x - leaf[0] : 0]
  })
  const [x, y] = leaf ?? pivot
  return { arms, seeds: [seed, scatter(x, y)] }
}
export function bent(a: Arm, b: Arm, t: number): Arm {
  const mix = (i: 0 | 1 | 2 | 3) => a[i] + (b[i] - a[i]) * t
  return [mix(0), mix(1), mix(2), mix(3)]
}
/** A number from 0 to 1 that belongs to a place. */
export function scatter(x: number, y: number) {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return n - Math.floor(n)
}
/**
 * Air is mostly calm, with a gust now and then. A gust leans a twig around the place where it is attached,
 * then the twig swings back at its own pace. Leaves are light, so they flutter faster and on their own.
 */
export const air = `
  uniform float clock;
  float gust(float t){
    return smoothstep(.1,2.4,sin(.41*t)+sin(.67*t+1.3)+sin(1.13*t+2.1));
  }
  vec2 sway(vec4 arms,vec2 seeds){
    float blow=gust(clock-seeds.x*.8);
    float after=gust(clock-.9-seeds.x*.8);
    float twig=.026*blow+(.005+.017*after)*sin((1.5+1.7*seeds.x)*clock+seeds.x*41.);
    float quiver=.55+.45*sin((.7+.9*seeds.y)*clock+seeds.y*67.);
    float leaf=(.05+.2*blow)*quiver*sin((4.2+3.6*seeds.y)*clock+seeds.y*29.);
    return arms.xy*twig+arms.zw*leaf;
  }`
