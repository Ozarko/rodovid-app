const trunk = 'M-20 -4 Q-18 -9 -12 -10.6 Q-6.5 -11.5 -2.1 -8.4 Q5.2 -4.2 21 1 Q-12 19 -20 -4Z'
const crown = 'M-21 -9 Q-17 -19 -6 -11 L-4.6 -10 Q-4 -4 -10 -1 Q-17 0 -20 -4Z'
const beak = 'M-27 -6 L-21 -9 L-16 -8 L-16 -5 L-20 -4Z'
/** Body and head are outlined first and filled after, so the neck has no seam however the head turns. */
export function Bird({ folded = false }) {
  return (
    <>
      <path data-far="" transform={folded ? 'scale(1 0)' : undefined} fill="#534440" d="M-6 0 Q-19 -24 8 -48 Q-1 -27 12 0Z" />
      <path data-tail="" d="M8 -3 Q27 0 52 -13 L24 3 L53 11 Q30 8 9 6Z" />
      <path data-trunk="" d={trunk} />
      <path data-crown="" d={crown} />
      <path data-beak="" d={beak} />
      <g stroke="none">
        <g data-trunk="">
          <path d={trunk} />
          <path fill="#f8f7f4" d="M-13 4 Q-9 -2 11 4 Q-4 12 -13 4" />
        </g>
        <path data-crown="" d={crown} />
        <g data-beak="">
          <path d={beak} />
          <path fill="#ca7445" d="M-20 -5 Q-15 -2 -10 -5 L-13 4 Q-18 1 -20 -5" />
        </g>
        <circle data-eye="" cx="-16" cy="-9" r="1.15" fill="#f8f7f4" />
      </g>
      <g data-wing="">
        <path d="M-8 -3 Q-4 -13 11 -9 L37 2 Q3 6 -8 -3Z" />
        <path fill="none" stroke="#d79868" strokeWidth="1" d="M-4 -5 Q5 -9 28 0 M1 -3 L17 0" />
      </g>
    </>
  )
}
