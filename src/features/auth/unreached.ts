import { watch } from '../outage/watch'
import { words } from '../outage/words'

/** Why nothing came back, when it is not about what was written. */
export function unreached() {
  const { outage } = watch.now()
  return outage ? `${words[outage].title}. ${words[outage].text}` : 'Не вдалося з’єднатися. Перевірте інтернет і спробуйте ще раз.'
}
