import { tableLabels, blockingRows } from './research-model'
import type { Summary } from './research-model'

export function ResearchSummary({ summary }: { summary: Summary }) {
  return (
    <div className="space-y-3">
      <p className="font-semibold">{blockingRows(summary)} записів потребують перевірки · {summary.issues.length} груп помилок</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        {Object.entries(summary.counts).map(([table, row]) => (
          <div className="rounded border border-line p-3" key={table}>
            <dt className="font-bold">{tableLabels[table as keyof typeof tableLabels]}</dt>
            <dd>+{row.add} нових · {row.edit} змінено · {row.unchanged} без змін</dd>
            <dd>{row.missing} відсутніх · {row.conflict} конфліктів · {row['manual-only']} ручних записів</dd>
          </div>
        ))}
      </dl>
      {summary.issues.length > 0 && (
        <details className="rounded border border-line p-3">
          <summary className="cursor-pointer font-semibold">Причини зупинки</summary>
          <ul className="mt-2 list-disc pl-5 break-words">
            {summary.issues.map((issue, index) => <li key={index}>{issue.reason}</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

export const actionClass = 'min-h-11 rounded border border-line px-3 py-2 font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2'

