import { siteOf, webFrom } from './web.ts'

/** How to reach a living relative. The archive takes only these kinds, each in one exact form. */
export const contactWords = {
  phone: 'Телефон',
  email: 'Пошта',
  telegram: 'Telegram',
  viber: 'Viber',
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
  instagram: 'Instagram',
  link: 'Інше посилання',
} as const
export type ContactKind = keyof typeof contactWords
export interface Contact {
  id: string
  kind: ContactKind
  value: string
}
export const isContactKind = (kind: string): kind is ContactKind => Object.hasOwn(contactWords, kind)
export const contactKinds = Object.keys(contactWords).filter(isContactKind)

const number = /^\+[1-9]\d{7,14}$/
/** The same forms as in the database, which refuses everything else. */
const forms: Record<ContactKind, RegExp> = {
  phone: number,
  viber: number,
  whatsapp: number,
  email: /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/,
  telegram: /^(\+[1-9]\d{7,14}|[A-Za-z]\w{3,31})$/,
  facebook: /^https:\/\/www\.facebook\.com\/[A-Za-z0-9._%/?=&-]+$/,
  instagram: /^[A-Za-z0-9._]{1,30}$/,
  link: /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:\d+)?([/?#][^\s<>"]*)?$/,
}

/** A number as people write it: with spaces, with brackets, or from the zero of a Ukrainian number. */
function numberFrom(said: string) {
  const bare = said.replace(/[\s().-]/g, '').replace(/^00/, '+')
  if (/^0\d{9}$/.test(bare)) return `+38${bare}`
  return /^380\d{9}$/.test(bare) ? `+${bare}` : bare
}
const within = (site: string, host: string) => site === host || site.endsWith(`.${host}`)
/** The page on one of these sites. Undefined means that the words are not an address there. */
function pageOn(said: string, hosts: string[]) {
  const address = said.includes('/') ? webFrom(said) : undefined
  return address && hosts.some((host) => within(siteOf(address), host)) ? new URL(address) : undefined
}
const nameOn = (said: string, hosts: string[]) => pageOn(said, hosts)?.pathname.split('/')[1] ?? said.replace(/^@/, '')
const phoneLike = (said: string) => /^[+\d][\d\s().-]*$/.test(said)
function facebookFrom(said: string) {
  const page = pageOn(said, ['facebook.com', 'fb.com'])
  if (!page) return /^@?[A-Za-z0-9.]+$/.test(said) ? `https://www.facebook.com/${said.replace(/^@/, '')}` : said
  const id = page.searchParams.get('id')
  return `https://www.facebook.com${page.pathname.replace(/\/+$/, '')}${id ? `?id=${id}` : ''}`
}
const from: Record<ContactKind, (said: string) => string> = {
  phone: numberFrom,
  viber: numberFrom,
  whatsapp: numberFrom,
  email: (said) => said,
  telegram: (said) => (phoneLike(said) ? numberFrom(said) : nameOn(said, ['t.me', 'telegram.me'])),
  facebook: facebookFrom,
  instagram: (said) => nameOn(said, ['instagram.com']),
  link: (said) => webFrom(said) ?? '',
}
/** What a person wrote, in the one form the archive keeps. Undefined means that it cannot be understood. */
export function contactFrom(kind: ContactKind, words: string) {
  const value = from[kind](words.trim())
  return value.length <= 300 && forms[kind].test(value) ? value : undefined
}
const addresses: Record<ContactKind, (value: string) => string> = {
  phone: (value) => `tel:${value}`,
  email: (value) => `mailto:${value}`,
  telegram: (value) => `https://t.me/${value}`,
  viber: (value) => `viber://chat?number=${encodeURIComponent(value)}`,
  whatsapp: (value) => `https://wa.me/${value.slice(1)}`,
  facebook: (value) => value,
  instagram: (value) => `https://www.instagram.com/${value}/`,
  link: (value) => value,
}
/** Where a contact leads. Nothing that is not in its exact form becomes a link. */
export const hrefOf = ({ kind, value }: Pick<Contact, 'kind' | 'value'>) =>
  forms[kind].test(value) ? addresses[kind](value) : undefined
/** One word for the line under a name. Of a site people know its name. */
export const wordOf = ({ kind, value }: Pick<Contact, 'kind' | 'value'>) =>
  kind === 'link' ? siteOf(value) : contactWords[kind]
/** A number and a letter are read and copied, everything else is only opened. */
export const isRead = ({ kind }: Pick<Contact, 'kind'>) => kind === 'phone' || kind === 'email'
