import { useSyncExternalStore } from 'react'

interface Question {
  words: string
  /** What the button that gives the words up says. */
  go: string
  answer: (yes: boolean) => void
}
let asked: Question | undefined
const listeners = new Set<() => void>()
function put(next: Question | undefined) {
  asked = next
  for (const tell of listeners) tell()
}
/** Asks before something written is lost. Only one question is asked at a time. */
export function doubt(words: string, go: string) {
  asked?.answer(false)
  return new Promise<boolean>((done) => {
    put({
      words,
      go,
      answer: (yes) => {
        put(undefined)
        done(yes)
      },
    })
  })
}
const listen = (tell: () => void) => {
  listeners.add(tell)
  return () => {
    listeners.delete(tell)
  }
}
export const useDoubt = () =>
  useSyncExternalStore(
    listen,
    () => asked,
    () => undefined,
  )
