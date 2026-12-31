import type { ComponentProps } from 'react'

const signs = {
  edit: 'M3 15l.8-3.4L12 3.4l2.6 2.6-8.2 8.2L3 15zM10.4 5l2.6 2.6',
  save: 'M3.5 9.5l3.7 3.7 7.3-8',
  cancel: 'M4.5 4.5l9 9M13.5 4.5l-9 9',
  remove: 'M3.5 5h11M7 5V3.4h4V5M5 5l.7 9.6h6.6L13 5M7.6 7.6v4.6M10.4 7.6v4.6',
  add: 'M9 3.5v11M3.5 9h11',
  camera: 'M2.5 6h3l1.2-1.9h4.6L12.5 6h3v8.5h-13zM9 7.6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  back: 'M15 9H3.5M8 4.5L3.5 9 8 13.5',
  picture: 'M3 4h12v10H3zM3 12l3.6-3.6 3 3L12 9l3 3',
}
export function Sign({ sign }: { sign: keyof typeof signs }) {
  return (
    <svg
      aria-hidden
      className="act"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={signs[sign]} />
    </svg>
  )
}
interface ActProps extends ComponentProps<'button'> {
  sign: keyof typeof signs
}
/** An action is a word with a sign. Only the pencil and the camera are known well enough to stand alone. */
export function Act({ sign, children, type = 'button', ...props }: ActProps) {
  return (
    <button type={type} {...props}>
      <Sign sign={sign} />
      {children}
    </button>
  )
}
