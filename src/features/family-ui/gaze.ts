import type { Spot } from './yarn.ts'

export interface Sight {
  left: number
  top: number
  scale: number
  w: number
  h: number
  scroll: number
}
export type Aim = Pick<Sight, 'left' | 'top' | 'scale'>
export interface Trip {
  now: number
  span: number
  flowing: boolean
  shift?: Spot
  /** Between the tree and a page. */
  passing?: boolean
}
