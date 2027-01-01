interface LetterSentProps {
  email: string
  /** When the letter goes at all. The same is said to everybody, so nobody learns who has an account. */
  provided: string
  steps: string[]
  /** What to do when nothing comes. */
  otherwise: string
  /** What has just happened here. */
  message?: string
  /** Where to go from here. */
  children: React.ReactNode
}
/** The screen after a letter was asked for: where it goes, what to do with it, and what to do without it. */
export function LetterSent({ email, provided, steps, otherwise, message, children }: LetterSentProps) {
  return (
    <div className="sent mt-6 max-w-md">
      <h2 className="text-lg font-semibold" tabIndex={-1} ref={(title) => { title?.focus() }}>Лист надіслано</h2>
      <p>Він піде на <strong>{email}</strong>, якщо {provided}.</p>
      <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <p>{otherwise}</p>
      <p role="status">{message}</p>
      <div className="ways">{children}</div>
    </div>
  )
}
