/** The address of a record on a site, as people paste it. Undefined means that it cannot be opened. */
export function webFrom(words: string) {
  const said = words.trim()
  if (!said || /\s/.test(said)) return undefined
  const full = /^[a-z][a-z\d+.-]*:/i.test(said) ? said : `https://${said}`
  if (!URL.canParse(full)) return undefined
  const { protocol, hostname, username, password, href } = new URL(full)
  if (!/^https?:$/.test(protocol) || !hostname.includes('.') || username || password || href.length > 2000) return undefined
  // What closes a sentence is not a part of an address, and inside of one it is written in code.
  return href.replace(/[.,;]+$/, '').replace(/\)+$/, (all) => '%29'.repeat(all.length))
}
/** The site in a word: people know "familysearch.org", not the whole address. */
export const siteOf = (address: string) => (URL.canParse(address) ? new URL(address).hostname.replace(/^www\./, '') : address)

export interface Piece {
  text: string
  address?: string
}
/** Plain words and the addresses among them. */
export function piecesOf(text: string): Piece[] {
  return text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)])/).flatMap((part, i) => {
    if (!part) return []
    return i % 2 ? { text: siteOf(part), address: part } : { text: part }
  })
}
