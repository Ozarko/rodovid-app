import { piecesOf } from './web'

/** Words in which every address of a site can be opened. */
export function Linked({ text }: { text: string }) {
  return piecesOf(text).map(({ text: words, address }, i) =>
    address ? (
      <a key={i} href={address} title={address} target="_blank" rel="noreferrer">
        {words}
      </a>
    ) : (
      words
    ),
  )
}
