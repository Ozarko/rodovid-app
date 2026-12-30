import { useEffect, useState } from 'react'

type ThemeMode = 'light' | 'dark' | 'auto'
const NEXT = { auto: 'light', light: 'dark', dark: 'auto' } as const

function getInitialMode(): ThemeMode {
  const stored = window.localStorage.getItem('theme')
  return stored === 'light' || stored === 'dark' ? stored : 'auto'
}

function applyThemeMode(mode: ThemeMode) {
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const resolved = mode === 'auto' ? (dark ? 'dark' : 'light') : mode
  document.documentElement.classList.remove('light', 'dark')
  document.documentElement.classList.add(resolved)
  if (mode === 'auto') {
    document.documentElement.removeAttribute('data-theme')
  } else {
    document.documentElement.setAttribute('data-theme', mode)
  }
  document.documentElement.style.colorScheme = resolved
}

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>('auto')
  useEffect(() => {
    const initialMode = getInitialMode()
    setMode(initialMode)
    applyThemeMode(initialMode)
  }, [])
  useEffect(() => {
    if (mode !== 'auto') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => { applyThemeMode('auto') }
    media.addEventListener('change', onChange)
    return () => { media.removeEventListener('change', onChange) }
  }, [mode])
  function toggleMode() {
    const next = NEXT[mode]
    setMode(next)
    applyThemeMode(next)
    window.localStorage.setItem('theme', next)
  }
  return <button type="button" onClick={toggleMode} className="rounded-full border border-chip-line px-3 py-1.5" aria-label="Змінити тему">Тема: {mode}</button>
}
