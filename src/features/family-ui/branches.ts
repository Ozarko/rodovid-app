import { taper, world, type Cord } from './yarn'
import type { Network } from './scene'
import { boughs } from './boughs'
import { air, type Sway } from './sway'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three'

import { fork, type Strand } from './weave'

let instances = 0

export function ribbons(strands: Strand[], scale: number) {
  const xyz: number[] = [],
    colors: number[] = [],
    times: number[] = [],
    arms: number[] = [],
    seeds: number[] = [],
    indices: number[] = []
  for (const { points, color, size, start, end, sway, perch } of strands) {
    const tint = new Color(color)
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)] ?? p,
        b = points[Math.min(points.length - 1, i + 1)] ?? p
      const dx = b.x - a.x,
        dy = b.y - a.y
      const wide = perch ? size : size * taper((i - fork) / (points.length - 1 - fork))
      const radius = Math.max(0.83 / scale, wide) / (2 * Math.max(0.01, Math.hypot(dx, dy)))
      const index = times.length
      for (const sign of [-1, 1]) {
        arms.push(...(sway?.arms[i] ?? [0, 0, 0, 0]))
        seeds.push(...(sway?.seeds ?? [0, 0]))
        xyz.push(p.x + sign * dy * radius, p.y - sign * dx * radius, p.z)
        colors.push(tint.r, tint.g, tint.b)
        times.push(start + ((end - start) * i) / (points.length - 1))
      }
      if (i) indices.push(index - 2, index - 1, index, index, index - 1, index + 1)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('arms', new Float32BufferAttribute(arms, 4))
  geometry.setAttribute('seeds', new Float32BufferAttribute(seeds, 2))
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('arrival', new Float32BufferAttribute(times, 1))
  return geometry
}

function rendererFor(canvas: HTMLCanvasElement) {
  try {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
    if (!gl) return null
    const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
    // Asking for errors makes the page wait for the graphics card in the middle of a flight.
    renderer.debug.checkShaderErrors = import.meta.env.DEV
    return renderer
  } catch {
    return null
  }
}
/** Tells the page whether the threads are drawn here or have to be plain lines. */
export function mark(drawn: boolean) {
  document.documentElement.dataset.threads = drawn ? 'drawn' : 'plain'
  window.dispatchEvent(new Event('threads'))
}
export function setup(canvas: HTMLCanvasElement, threads: Mesh) {
  const renderer = rendererFor(canvas)
  canvas.dataset.renderer = renderer ? String(++instances) : 'static'
  mark(!!renderer)
  const scene = new Scene()
  const progress = { value: 1 }
  const clock = { value: 6 }
  const material = new ShaderMaterial({
    side: DoubleSide,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    uniforms: { progress, clock, density: { value: 1 } },
    vertexShader: `
      attribute vec4 arms;
      attribute vec2 seeds;
      ${air}
      attribute float arrival;
      varying vec3 dye;
      varying float t;
      void main(){
        t=arrival;
        dye=color*(1.+position.z*.009);
        vec3 pos=position;
        // The air wakes only when the tree has grown.
        pos.xy+=smoothstep(2.2,4.2,clock)*sway(arms,seeds);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      uniform float progress,density;
      varying vec3 dye;
      varying float t;
      void main(){
        float woven=progress;
        if(t>woven) discard;
        float light=smoothstep(woven-.048,woven,t)*(1.-smoothstep(.92,1.,woven));
        gl_FragColor=vec4(mix(dye,vec3(.94,.45,.14),light),density);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(new BufferGeometry(), material)
  // The tree fills the view, so measuring all its points to see whether it is there is wasted work.
  mesh.frustumCulled = false
  scene.add(mesh, threads)
  const camera = new OrthographicCamera()
  camera.position.z = 100
  // The browser builds the shaders while the first tree grows, and not in the middle of the flight.
  renderer?.compile(scene, camera)
  return { scene, renderer, mesh, camera, progress, material, clock }
}

const origin = [428, 244] as const
export const unit = 0.16
const scaled = ({ arms, seeds }: Sway): Sway => ({
  arms: arms.map(([a, b, c, d]) => [a * unit, b * unit, c * unit, d * unit]),
  seeds,
})
/** Family threads on the shared layer. */
export function kinCords(network: Network): Cord[] {
  return (network.threads ?? boughs(network)).map(({ key, points, color, width, sway, root, perch, heart }) => ({
    key,
    heart,
    root,
    perch,
    points: points.map(([x, y]) => [origin[0] + x * unit, origin[1] + y * unit] as const),
    color,
    width: width * unit,
    sway: sway && scaled(sway),
    space: world,
  }))
}
/** The first tree as cords: every strand is a root and a bough, and twigs stay on their boughs. */
export function crownCords(strands: Strand[]): Cord[] {
  let count = 0
  return strands.flatMap(({ points, color, size, sway, perch }): Cord[] => {
    const spots = points.map(({ x, y }) => [x, y] as const)
    const shade = points.map(({ z }) => 1 + z * 0.009)
    const look = { color, width: size, space: world } as const
    if (perch) return [{ key: `${perch.shoot}~${perch.fork}`, points: spots, sway, perch, ...look }]
    const name = `${String(count >> 3)}|${String(count++ % 8)}`
    return [
      {
        key: `ground${name}`,
        root: true,
        points: spots.slice(0, fork + 1).reverse(),
        shade: shade.slice(0, fork + 1).reverse(),
        ...look,
      },
      { key: `crown${name}`, points: spots.slice(fork), shade: shade.slice(fork), tapers: true, ...look },
    ]
  })
}
type Gl = ReturnType<typeof setup>
/** The window or the drawing changed its size. */
export function refit(
  { renderer, mesh }: Gl,
  strands: Strand[],
  { w, h, dpr, scale }: { w: number; h: number; dpr: number; scale: number },
) {
  renderer?.setPixelRatio(dpr)
  renderer?.setSize(w, h, false)
  mesh.geometry.dispose()
  mesh.geometry = ribbons(strands, scale)
}
export function discard({ renderer, mesh, material }: Gl) {
  mesh.geometry.dispose()
  material.dispose()
  renderer?.dispose()
}
