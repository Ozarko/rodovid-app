import { useLocation } from '@tanstack/react-router'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Act } from './Act'
import { Relative } from './Relative'

interface Asked {
  path: string
  opener: HTMLElement
  person: string | undefined
}
const Door = createContext<(opener: HTMLElement, person?: string) => void>(() => undefined)

/** One dialog for the whole workspace. Every button that adds a relative opens it. */
export function RelativeRoom({ children }: { children: ReactNode }) {
  const path = useLocation({ select: (l) => l.pathname })
  const [asked, ask] = useState<Asked>()
  const open = useCallback(
    (opener: HTMLElement, person?: string) => {
      ask({ path, opener, person })
    },
    [path],
  )
  // Another page means that the reader has left the form.
  if (asked && asked.path !== path) ask(undefined)
  return (
    <Door.Provider value={open}>
      {children}
      {asked && (
        <Relative
          person={asked.person}
          close={() => {
            ask(undefined)
            asked.opener.focus({ preventScroll: true })
          }}
        />
      )}
    </Door.Provider>
  )
}
interface AddRelativeProps {
  /** Whose relative it is. Without it the dialog starts from the person chosen in the tree. */
  person?: { id: string; display_name: string }
  className: string
}
export function AddRelative({ person, className }: AddRelativeProps) {
  const open = useContext(Door)
  return (
    <Act
      sign="add"
      className={className}
      aria-haspopup="dialog"
      aria-label={person && `Додати родича: ${person.display_name}`}
      onClick={(event) => {
        open(event.currentTarget, person?.id)
      }}
    >
      Додати родича
    </Act>
  )
}
