import './meanwhile.css'
import type { Note } from './region'

/** One row of counted crosses, as along the edge of a cloth. */
function Row() {
  return (
    <svg aria-hidden height="9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <pattern id="crosses" width="27" height="9" patternUnits="userSpaceOnUse">
        <path d="M2 2l5 5M7 2l-5 5M11 2l5 5M16 2l-5 5" />
      </pattern>
      <rect width="100%" height="9" stroke="none" fill="url(#crosses)" />
    </svg>
  )
}
/** What went on around the family. No relative wrote it, so it never looks like a part of their record. */
export function Meanwhile({ own, note }: { own: string | null; note: Note | undefined }) {
  const text = own ?? note?.text
  if (!text) return null
  return (
    <aside className="meanwhile">
      <Row />
      <h4>{own ? 'Тим часом у краї' : note?.title}</h4>
      <div>
        <p>{text}</p>
        <small>
          {own ? (
            'Текст написав ШІ. Це тло епохи, а не запис родини.'
          ) : (
            <>
              Переказав ШІ за джерелом{' '}
              <a href={note?.source.url} target="_blank" rel="noreferrer">
                {note?.source.name}
              </a>
            </>
          )}
        </small>
      </div>
    </aside>
  )
}
