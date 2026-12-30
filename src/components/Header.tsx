import { Link } from '@tanstack/react-router'
import { ThemeToggle } from './ThemeToggle'

export function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-header-bg px-4">
      <nav className="page-wrap flex items-center gap-4 py-4">
        <Link to="/" className="font-semibold text-sea-ink">Родовід</Link>
        <Link to="/about" className="nav-link">Про проєкт</Link>
        <div className="ml-auto"><ThemeToggle /></div>
      </nav>
    </header>
  )
}
