import { useId } from 'react'
export function Portrait({ seed, name, photo }: { seed: number; name: string; photo?: string }) {
  const id = useId().replaceAll(':', '')
  const hair = ['#594438', '#322e29', '#aa7043', '#695747', '#dad3bd'][seed % 5]
  const coat = ['#29483d', '#944f35', '#425361', '#635248'][seed % 4]
  const skin = ['#d6a27b', '#ecc39c', '#bd8965'][seed % 3]
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={name + (photo ? '' : ' · ілюстрація')}>
      <defs>
        <clipPath id={id}>
          <circle cx="50" cy="50" r="49" />
        </clipPath>
      </defs>
      <g clipPath={'url(#' + id + ')'}>
        {photo ? (
          <image href={photo} width="100" height="100" preserveAspectRatio="xMidYMid slice" />
        ) : (
          <>
            <rect width="100" height="100" fill={seed % 2 ? '#d3c8aa' : '#b7c5b6'} />
            <path fill={hair} d={seed % 2 ? 'M18 80Q28 60 24 34C22 0 78 1 77 37L85 80Z' : 'M26 45Q15 10 47 12Q85 4 74 49Z'} />
            <path fill={skin} d="M40 51L38 70L23 80L50 97L76 79L61 70L59 51" />
            <path fill={coat} d="M0 105Q3 75 38 69L51 85L62 69Q96 75 100 105" />
            <path fill="#f6e9cd" d="M37 66L50 83L36 78L31 71M62 66L50 83L65 78L68 71" />
            <g transform={'rotate(' + String(((seed % 7) - 3) * 2) + ' 50 44)'}>
              <ellipse cx="50" cy="42" rx={19 + (seed % 4)} ry="26" fill={skin} />
              <path fill="#864c37" opacity=".25" d="M52 18Q89 40 53 68L47 51L54 48Z" />
              <path
                fill={hair}
                d={seed % 3 ? 'M26 42Q23 9 52 12Q80 12 72 44Q67 23 55 24Q40 35 26 34' : 'M27 40Q18 16 41 14Q78 1 74 40L66 26Q45 31 37 23Z'}
              />
              <path stroke="#483728" strokeWidth="2" fill="none" d="M35 39l9 -1M55 38l9 1M37 43h5M56 43h5" />
              <path stroke="#954f39" fill="none" d="M49 42l-3 9h5M44 56q6 3 12 -1" />
              {seed % 4 === 0 && <path fill={hair} d="M38 58Q48 46 61 58L50 55Z" />}
              {seed % 5 === 1 && (
                <g stroke="#43372c" fill="none">
                  <circle cx="40" cy="44" r="7" />
                  <circle cx="59" cy="44" r="7" />
                  <path d="M47 43h5" />
                </g>
              )}
            </g>
          </>
        )}
      </g>
    </svg>
  )
}
