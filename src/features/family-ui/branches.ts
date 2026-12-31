let instances = 0
import type { View, Network } from './scene'
import { destination } from './scene'
import { CubicBezierCurve3, Vector3 } from 'three'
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

import type { Strand } from './weave'

export function ribbons(strands: Strand[], scale: number) {
  const xyz: number[] = [],
    colors: number[] = [],
    times: number[] = [],
    wind: number[] = [],
    indices: number[] = []
  for (const { points, color, size, start, end, flex } of strands) {
    const tint = new Color(color)
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)] ?? p,
        b = points[Math.min(points.length - 1, i + 1)] ?? p
      const dx = b.x - a.x,
        dy = b.y - a.y
      const radius = Math.max(0.83 / scale, size) / (2 * Math.max(0.01, Math.hypot(dx, dy)))
      const index = times.length
      for (const sign of [-1, 1]) {
        const f = i / (points.length - 1)
        wind.push(p.x, p.y, flex[0] + (flex[1] - flex[0]) * f, flex[0] === 1 ? 1 - Math.abs(2 * f - 1) : 0)
        xyz.push(p.x + sign * dy * radius, p.y - sign * dx * radius, p.z)
        colors.push(tint.r, tint.g, tint.b)
        times.push(start + ((end - start) * i) / (points.length - 1))
      }
      if (i) indices.push(index - 2, index - 1, index, index, index - 1, index + 1)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('wind', new Float32BufferAttribute(wind, 4))
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('arrival', new Float32BufferAttribute(times, 1))
  return geometry
}

function rendererFor(canvas: HTMLCanvasElement) {
  try {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
    return gl ? new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true }) : null
  } catch {
    return null
  }
}
export function setup(canvas: HTMLCanvasElement) {
  const renderer = rendererFor(canvas)
  canvas.dataset.renderer = renderer ? String(++instances) : 'static'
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
      attribute vec4 wind;
      uniform float clock;
      attribute float arrival;
      varying vec3 dye;
      varying float t;
      void main(){
        t=arrival;
        dye=color*(1.+position.z*.009);
        vec3 pos=position;
        float phase=dot(wind.xy,vec2(-.012,.007));
        float gust=pow(.5+.5*sin(clock*.69+phase*.25),6.);
        float breeze=smoothstep(2.2,3.6,clock)*(.68+.58*gust);
        float sway=2.2*sin(1.54*clock+phase)+.7*sin(2.43*clock+phase*1.67);
        float tip=sin(clock*4.7+dot(wind.xy,vec2(.071,.052)));
        pos.xy+=breeze*(wind.z*vec2(sway,.58*sin(clock*1.9+phase))+
                         wind.w*vec2(.92*tip,.49*tip));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      uniform float progress,density;
      varying vec3 dye;
      varying float t;
      void main(){
        if(t>progress) discard;
        float light=smoothstep(progress-.048,progress,t)*(1.-smoothstep(.92,1.,progress));
        gl_FragColor=vec4(mix(dye,vec3(.94,.45,.14),light),density);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(new BufferGeometry(), material)
  scene.add(mesh)
  const camera = new OrthographicCamera()
  camera.position.z = 100
  return { scene, renderer, mesh, camera, progress, material, clock }
}

const origin = new Vector3(428, 244, 20)
export const unit = 0.16
function branches(network: Network) {
  const point = (angle: number, r: number) =>
    origin.clone().add(new Vector3(Math.sin(angle) * r * unit, -Math.cos(angle) * r * unit, 0))
  return network.links.map(({ source: a, target: b, partner }): Strand => {
    const mid = (a.r + b.r) / 2
    return {
      points: new CubicBezierCurve3(
        point(a.angle, a.r),
        point(a.angle, mid),
        point(b.angle, mid),
        point(b.angle, b.r),
      ).getPoints(22),
      color: partner ? '#bb693d' : '#663e2e',
      size: 0.85,
      start: 0,
      end: 0,
      flex: [0, 0],
    }
  })
}
const thread: Strand = {
  points: new CubicBezierCurve3(
    origin,
    new Vector3(600, 90, 20),
    new Vector3(456, 460, 20),
    new Vector3(640, 340, 20),
  ).getPoints(96),
  color: '#a3442c',
  size: 1.2,
  start: 0,
  end: 0,
  flex: [0, 0],
}

export function pathsFor(view: View) {
  const mode = destination(view)
  if (mode === 'archive' || mode === 'research' || mode === 'evidence') return [thread]
  if ((mode === 'tree' || mode === 'person') && view.network) return branches(view.network)
  return []
}
