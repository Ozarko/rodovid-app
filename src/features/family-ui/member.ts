import { createContext, useContext } from 'react'
export interface Member {
  userId: string
  role: 'viewer' | 'editor' | 'admin'
  person_id: string | null
}
export const Membership = createContext<Member | null>(null)
export function useMember() {
  const member = useContext(Membership)
  if (!member) throw new Error('Membership required')
  return member
}

export const TreeSelection = createContext<[string | null, (id: string) => void] | null>(null)
