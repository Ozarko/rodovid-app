import { useEffect, useState } from 'react'
import { changeRelease, checkRelease, listReleases } from './research-api'
import type { Release, ReleaseAction } from './research-api'
import { hasBlockers } from './research-model'
import { actionClass, ResearchSummary } from './research-summary'

const statusLabels = {
  draft: 'Чернетка', review: 'На перевірці', approved: 'Затверджено',
  rejected: 'Відхилено', applied: 'Застосовано',
}
const actionLabels = {
  submit: 'Подати на перевірку', approved: 'Затвердити', rejected: 'Відхилити', apply: 'Застосувати до родоводу',
}

export function ResearchQueue({ refresh, onChanged }: { refresh: number; onChanged: (applied: boolean) => void }) {
  const [releases, setReleases] = useState<Release[]>([])
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError(false)
    void listReleases().then((rows) => { if (active) setReleases(rows) })
      .catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh, reload])
  return (
    <section className="space-y-3">
      <h3 className="text-lg font-semibold">2. Черга досліджень</h3>
      <button className={actionClass} type="button" disabled={loading} onClick={() => { setReload(reload + 1) }}>Оновити чергу</button>
      {loading && <p role="status">Завантаження черги…</p>}
      {error && <p role="alert">Не вдалося отримати чергу. Оновіть її.</p>}
      {!error && !loading && releases.length === 0 && <p>Чернеток ще немає.</p>}
      {!error && !loading && releases.map((release) => (
        <ReleaseCard key={release.id + ':' + String(release.revision)} release={release} onChanged={onChanged} />
      ))}
    </section>
  )
}

function ReleaseCard({ release, onChanged }: { release: Release; onChanged: (applied: boolean) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <article className="space-y-2 rounded border border-line p-3">
      <h4 className="break-all font-semibold">{release.source_name}</h4>
      <p>{statusLabels[release.status]} · версія {release.revision} · {new Date(release.created_at).toLocaleString('uk-UA')}</p>
      <button type="button" className={actionClass} aria-expanded={open} onClick={() => { setOpen(!open) }}>{open ? 'Згорнути' : 'Переглянути зміни'}</button>
      {open && <ResearchSummary summary={release.diff_summary} />}
      {open && <ReleaseActions release={release} onChanged={onChanged} />}
    </article>
  )
}

function permittedActions(status: Release['status']): ReleaseAction[] {
  switch (status) {
    case 'draft': return ['submit']
    case 'review': return ['approved', 'rejected']
    case 'approved': return ['apply']
    case 'rejected':
    case 'applied': return []
  }
}

function ReleaseActions({ release, onChanged }: { release: Release; onChanged: (applied: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<ReleaseAction | null>(null)
  const [message, setMessage] = useState('')
  const blocked = hasBlockers(release.diff_summary)
  async function execute(action: ReleaseAction) {
    setBusy(true)
    setMessage('')
    try {
      if ((action === 'approved' || action === 'apply') && (blocked || await checkRelease(release) > 0)) {
        setMessage('Є невирішені зміни. Створіть виправлену чернетку.')
        return
      }
      await changeRelease(release, action)
      setPending(null)
      onChanged(action === 'apply')
    } catch { setMessage('Дію не виконано. Можливо, версія або база змінилася. Оновіть чергу перед повтором.') }
    finally { setBusy(false) }
  }
  const actions = permittedActions(release.status)
  if (actions.length === 0) return null
  return (
    <div className="space-y-2">
      {blocked && <p role="status">Затвердження та застосування заблоковані до виправлення конфліктів і помилок.</p>}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {actions.map((action) => (
          <button key={action} type="button" className={actionClass} disabled={busy || (blocked && (action === 'approved' || action === 'apply'))}
            onClick={() => { setPending(action) }}>{actionLabels[action]}</button>
        ))}
      </div>
      {pending && <ConfirmAction action={pending} busy={busy} onCancel={() => { setPending(null) }} onConfirm={() => { void execute(pending) }} />}
      <p role="status">{message}</p>
    </div>
  )
}

function ConfirmAction({ action, busy, onCancel, onConfirm }: { action: ReleaseAction; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <aside className="space-y-2 rounded border border-line p-3">
      <p className="font-semibold">Підтвердити: {actionLabels[action]}?</p>
      <p>{action === 'apply' ? 'Ця дія оновить спільний родовід після серверної перевірки. Попередні імпорти залишаться в історії.' : 'Ця дія змінює лише стан чернетки; родовід не зміниться.'}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={actionClass} onClick={onCancel}>Скасувати</button>
        <button type="button" disabled={busy} className={actionClass} onClick={onConfirm}>Підтвердити</button>
      </div>
    </aside>
  )
}

