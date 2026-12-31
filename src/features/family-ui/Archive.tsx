import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useDeferredValue, useMemo, useState } from 'react'
import { count, library, search, type Library } from './books'
import { useGraph } from './data'
import { useMember } from './member'
import { archive } from './records'
import { Smooth } from './Smooth'
import './story.css'

type Book = Library[number]['books'][number]
type Entry = Book['entries'][number]
const records: [string, string, string] = ['запис', 'записи', 'записів']
const people: [string, string, string] = ['людина', 'людини', 'людей']

function useLibrary() {
  const { userId } = useMember()
  const graph = useGraph()
  const { data, isError } = useQuery({
    queryKey: ['archive', userId],
    retry: false,
    queryFn: ({ signal }) => archive(signal),
  })
  const groups = useMemo(() => data && graph.data && library(data.sources, data.quotes, graph.data), [data, graph.data])
  return { groups, failed: isError || graph.isError }
}
function Record({ entry: { text, scan, people } }: { entry: Entry }) {
  return (
    <li>
      {(text || !people.length) && <p>{text || 'Без опису'}</p>}
      {people.length > 0 && (
        <p className="who">
          {people.map(({ id, name, facts }) => (
            <span key={id}>
              <Link to="/ui/person/$id" params={{ id }}>
                {name}
              </Link>
              {facts.length > 0 && ` ${facts.join(', ')}`}
            </span>
          ))}
        </p>
      )}
      {scan && (
        <a href={scan} target="_blank" rel="noreferrer">
          На сайті архіву
        </a>
      )}
    </li>
  )
}
const page = 40
function Records({ entries }: { entries: Entry[] }) {
  const [shown, show] = useState(page)
  return (
    <>
      <ul>
        {entries.slice(0, shown).map((entry) => (
          <Record key={entry.key} entry={entry} />
        ))}
      </ul>
      {entries.length > shown && (
        <button
          onClick={() => {
            show(shown + page)
          }}
        >
          Показати ще {Math.min(page, entries.length - shown)}
        </button>
      )}
    </>
  )
}
/** A book opens in place. While searching, the books that hold the answer are already open. */
function Volume({ book, found }: { book: Book; found: boolean }) {
  const [opened, open] = useState<boolean>()
  const shown = opened ?? found
  return (
    <details
      className="book"
      open={shown}
      onToggle={({ currentTarget }) => {
        if (currentTarget.open !== shown) open(currentTarget.open)
      }}
    >
      <summary>
        <span className="years">{book.years}</span>
        <span>
          <b>{book.name}</b>
          <small>{[...book.shelf, count(book.entries.length, records), count(book.people, people)].join(', ')}</small>
        </span>
      </summary>
      {shown && <Records entries={book.entries} />}
    </details>
  )
}
export function Archive() {
  const { groups, failed } = useLibrary()
  const [term, set] = useState('')
  const sought = useDeferredValue(term.trim())
  const found = useMemo(() => groups && search(groups, sought), [groups, sought])
  if (failed) return <p role="alert">Не вдалося прочитати архів. Оновіть сторінку або спробуйте пізніше.</p>
  if (!found) return <p role="status">Завантаження…</p>
  const books = found.flatMap((group) => group.books)
  const total = books.reduce((sum, book) => sum + book.entries.length, 0)
  return (
    <article className="story shelves" data-frame>
      <Smooth />
      <header>
        <h1>Архів</h1>
        <label className="field">
          <span>Прізвище, село, рік або слово із запису</span>
          <input
            type="search"
            value={term}
            onChange={({ target }) => {
              set(target.value)
            }}
          />
        </label>
        <p role="status">
          {books.length
            ? `${count(books.length, ['джерело', 'джерела', 'джерел'])}, ${count(total, records)}`
            : 'Нічого не знайдено. Спробуйте коротше слово або інше написання.'}
        </p>
      </header>
      {found.map((group) => (
        <section key={group.name} data-divide>
          <h2>{group.name}</h2>
          {group.books.map((book) => (
            <Volume key={`${book.id}${sought && 'found'}`} book={book} found={!!sought} />
          ))}
        </section>
      ))}
    </article>
  )
}
