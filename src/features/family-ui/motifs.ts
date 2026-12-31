/** The index of a dye in the skein. Every motif reads the far and near distance from the centre. */
export type Motif = (far: number, near: number) => 0 | 1 | 2 | 3 | undefined
type Row = readonly [when: boolean, dye: 0 | 1 | 2 | 3]
const first = (...rows: Row[]) => rows.find(([when]) => when)?.[1]

// Opillia: counted motifs named in studies of the region. They are drawn anew, not copied from a chart.
/** A rhombus with a cross of small figures inside, known from villages near Halych. */
const crossedRhombus: Motif = (far, near) =>
  first(
    [far + near === 8, 0],
    [far + near === 7, 1],
    [!far, 3],
    [!near && far < 5, 2],
    [near === 1 && far === 3, 3],
    [far === near && far === 2, 1],
  )
/** "Hachky": a rhombus with hooks. */
const hooks: Motif = (far, near) =>
  first(
    [far === 8 && near < 3, 1],
    [!near && far > 6, 1],
    [far + near === 6, 0],
    [far === near && (far === 4 || far === 5), 2],
    [far + near === 3, 2],
    [far + near < 2, 1],
  )
/** "Zubtsi": a rhombus with teeth. */
const teeth: Motif = (far, near) =>
  first(
    [far + near === 6, 0],
    [far + near === 7 && near % 2 === 1, 0],
    [far + near === 8 && near % 2 === 0, 1],
    [far + near === 4, 2],
    [far + near < 2, 3],
  )
/** Four small rhombuses inside the space of one. */
const fourRhombuses: Motif = (far, near) => {
  const around = Math.abs(far - 5) + near
  return first(
    [around === 3, 0],
    [around < 2, 2],
    [!far, 1],
    [far === near && (far === 5 || far === 6), 1],
    [far === near && far === 1, 1],
  )
}
/** "Zvizda": a star of eight rays. */
const star: Motif = (far, near) => {
  if (!far) return 3
  if (!near) return far < 4 ? 2 : undefined
  if (near > 4 || far === near || far > near + 4) return undefined
  return far - near > 2 ? 1 : 0
}
/** "Vikontsia": a square of four windows. */
const windows: Motif = (far, near) =>
  first(
    [far === 7, 0],
    [!near && far < 6, 1],
    [Math.abs(far - 3) + Math.abs(near - 3) === 1, 2],
    [far === 3 && near === 3, 3],
  )
/** "Khreshchate": two crossed arms with broadened ends. */
const crossing: Motif = (far, near) =>
  first(
    [far === 7 && near > 4, 1],
    [far === 6 && near === 4, 1],
    [far === near && far > 0 && far < 7, 0],
    [far - near === 1 && far > 2 && far < 6, 0],
    [!near && far < 3, 2],
    [!near && far > 4 && far < 8, 3],
  )
/** Rhombuses inside one another. */
const nested: Motif = (far, near) =>
  first([far + near === 8, 0], [far + near === 6, 1], [far + near === 4, 0], [far + near === 2, 2], [!far, 3])
export const opillia = [crossedRhombus, hooks, teeth, fourRhombuses, star, windows, crossing, nested]

// The Lemko country: small crosses, stars and rhombuses in two dyes, with much bare cloth around them.
const smallStar: Motif = (far, near) => {
  if (!far) return 1
  if (!near) return far < 7 ? 0 : undefined
  if (far === near) return far < 5 ? 1 : undefined
  return near === 1 && far > 3 && far < 6 ? 0 : undefined
}
const smallRhombus: Motif = (far, near) => first([far + near === 6, 0], [far + near === 4, 1], [far + near < 2, 0])
const doubleRhombus: Motif = (far, near) => first([far + near === 5 || far + near === 6, 0], [far + near < 3, 1])
const crosslet: Motif = (far, near) =>
  first(
    [!near && far < 6, 0],
    [far === 5 && near === 1, 0],
    [far === near && far === 2, 1],
    [far === 3 && near === 1, 1],
  )
const branchedCross: Motif = (far, near) =>
  first([!near && far < 7, 0], [far - near === 4 && near < 3, 1], [far === near && far < 3, 1])
const fourCrosses: Motif = (far, near) =>
  first([Math.abs(far - 4) + Math.abs(near - 4) < 2, 0], [far + near < 2, 1], [!near && far > 4 && far < 7, 1])
const starInRhombus: Motif = (far, near) =>
  first([far + near === 7, 0], [far === near && far < 3, 1], [!near && far < 5, 0])
const snow: Motif = (far, near) =>
  first([!near && far % 2 === 0 && far < 7, 0], [far === near && far < 5, 1], [far === 6 && near === 2, 1])
const chequer: Motif = (far, near) => first([far + near === 6, 0], [far + near < 6 && (far + near) % 2 === 0, 1])
const framedCross: Motif = (far, near) =>
  first([far === 5 && near < 4, 0], [far === 4 && near === 4, 1], [!near && far < 4, 1], [far === 2 && near === 1, 0])
export const lemko = [
  smallStar,
  smallRhombus,
  crosslet,
  doubleRhombus,
  branchedCross,
  fourCrosses,
  starInRhombus,
  snow,
  chequer,
  framedCross,
]
