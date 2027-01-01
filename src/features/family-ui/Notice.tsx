import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Sign } from './Act'

/** A page that has nothing to show says why, and leads back to the tree. */
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="notice">
      <h1>{title}</h1>
      <p>{children}</p>
      <Link className="pill" to="/ui/tree">
        <Sign sign="back" />
        До дерева
      </Link>
    </section>
  )
}
