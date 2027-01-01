/** Documents the living may keep. The list itself lives in the archive, which takes nothing else. */
const words: Record<string, string> = {
  birth: 'Свідоцтво про народження',
  marriage: 'Свідоцтво про шлюб',
  school: 'Атестат',
  diploma: 'Диплом',
  award: 'Грамота чи нагорода',
  other: 'Інший документ',
}
export const paperInWords = (kind: string) => words[kind] ?? 'невідомий вид'
/** Kinds this version of the application can name. */
export const papersAmong = (kinds: string[]) =>
  kinds.flatMap((key) => (words[key] ? [{ key, label: words[key] }] : []))
/** A document of the living goes with its kind. A photograph has none. */
export const sorted = <T extends object>(to: T | undefined, paper: string) => to && (paper ? { ...to, paper } : to)
