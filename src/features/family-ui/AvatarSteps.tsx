import { useMutation, useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Act } from './Act'
import type { Photograph } from './chapters'
import { Cropper } from './Cropper'
import { startOf } from './crop'
import { cut, usePicture, type Picture, type Source } from './darkroom'
import { smallCopy } from './life'
import { sign } from './lives'
import { useMember } from './member'
import { useSend, type Parcel, type Sent } from './send'

export type Stage = Source | 'choice' | 'removal'
/** Sends a portrait and says how it goes. Cutting it out belongs to the same work. */
export function useDelivery(done: (sent: Sent) => void) {
  const { mutateAsync } = useSend()
  const work = useMutation({ mutationFn: async (pack: () => Promise<Parcel>) => mutateAsync(await pack()) })
  return {
    busy: work.isPending,
    failed: work.isError,
    forget: work.reset,
    deliver: (pack: () => Promise<Parcel>) => {
      work.mutate(pack, { onSuccess: done })
    },
  }
}
type Delivery = ReturnType<typeof useDelivery>

export interface Step {
  go: (stage: Stage) => void
  cancel: () => void
}
export function Choice({ photos, removable, go, cancel }: Step & { photos: Photograph[]; removable: boolean }) {
  const { userId } = useMember()
  const pictures = photos.filter(({ photo }) => photo?.kind !== 'document')
  const paths = pictures.map(({ path }) => smallCopy(path))
  const links = useQuery({
    queryKey: ['photos', userId, paths],
    enabled: paths.length > 0,
    // The links live for an hour.
    staleTime: 45 * 60_000,
    retry: false,
    queryFn: () => sign(paths),
  }).data
  return (
    <>
      {pictures.length > 0 && (
        <ul>
          {pictures.map((one, i) => (
            <li key={one.path}>
              <button
                type="button"
                aria-label={[`Світлина ${String(i + 1)} з ${String(pictures.length)}`, one.taken]
                  .filter(Boolean)
                  .join(', ')}
                onClick={() => {
                  go(one)
                }}
              >
                {links?.get(smallCopy(one.path)) && (
                  <img src={links.get(smallCopy(one.path))} alt="" loading="lazy" decoding="async" draggable={false} />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <FilePick go={go} first={!pictures.length} />
        {removable && (
          <Act
            sign="remove"
            className="danger"
            onClick={() => {
              go('removal')
            }}
          >
            Прибрати портрет
          </Act>
        )}
        <Act sign="cancel" onClick={cancel}>
          Скасувати
        </Act>
      </div>
    </>
  )
}
/** A real button opens the file window, because the browser's own field cannot be put into our words. */
function FilePick({ go, first }: Pick<Step, 'go'> & { first: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Act sign="picture" onClick={() => input.current?.click()}>
        {first ? 'Вибрати фото' : 'Вибрати інше фото'}
      </Act>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={({ target }) => {
          const [file] = target.files ?? []
          if (file) go(file)
        }}
      />
    </>
  )
}
export function Removal({ work, go, remove }: Pick<Step, 'go'> & { work: Delivery; remove: () => void }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        remove()
      }}
    >
      <p>Дерево знову саме вибере світлину цієї людини. Самі світлини нікуди не зникнуть.</p>
      <div className="actions">
        <Act sign="remove" type="submit" disabled={work.busy}>
          Так, прибрати
        </Act>
        <Act
          sign="cancel"
          disabled={work.busy}
          onClick={() => {
            go('choice')
          }}
        >
          Ні, лишити
        </Act>
      </div>
      <Progress work={work} />
    </form>
  )
}
interface DarkroomProps extends Step {
  from: Source
  person: string
  work: Delivery
  pack: (file: File) => Parcel
}
const troubles = {
  lost: 'Не вдалося завантажити світлину. Перевірте інтернет і спробуйте ще раз.',
  unread:
    'Цей файл не вдалося відкрити як світлину. Так буває зі знімками з телефона у форматі HEIC. Збережіть його як JPG або виберіть інше фото.',
}
export function Darkroom({ from, go, cancel, ...rest }: DarkroomProps) {
  const picture = usePicture(from)
  if (typeof picture === 'object') return <Framing key={picture.url} {...{ picture, from, go, cancel }} {...rest} />
  return (
    <>
      {picture ? <p role="alert">{troubles[picture]}</p> : <p role="status">Завантажую світлину…</p>}
      <div className="actions">
        {picture === 'lost' && !(from instanceof File) && (
          <Act
            sign="picture"
            onClick={() => {
              go({ ...from })
            }}
          >
            Спробувати ще раз
          </Act>
        )}
        <Others {...{ go, cancel }} busy={false} />
      </div>
    </>
  )
}
function Framing({ picture, from, person, work, pack, go, cancel }: DarkroomProps & { picture: Picture }) {
  const [crop, change] = useState(() => startOf(picture, person, from instanceof File ? [] : from.photo?.people))
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        work.deliver(async () => pack(await cut(picture, crop)))
      }}
    >
      <Cropper {...{ picture, crop, change }} />
      <div className="actions">
        <Act sign="save" type="submit" disabled={work.busy}>
          Зберегти портрет
        </Act>
        <Others {...{ go, cancel }} busy={work.busy} />
      </div>
      <Progress work={work} />
    </form>
  )
}
function Others({ go, cancel, busy }: Step & { busy: boolean }) {
  return (
    <>
      <Act
        sign="picture"
        disabled={busy}
        onClick={() => {
          go('choice')
        }}
      >
        Інша світлина
      </Act>
      <Act sign="cancel" disabled={busy} onClick={cancel}>
        Скасувати
      </Act>
    </>
  )
}
function Progress({ work: { busy, failed } }: { work: Delivery }) {
  const own = useMember().role === 'admin'
  return (
    <>
      {busy && <p role="status">Надсилаю…</p>}
      {failed && <p role="alert">Не вдалося зберегти. Усе лишилося як було, спробуйте ще раз.</p>}
      {!own && <p className="fine">Спершу зміну перевірить адміністратор. До того вона матиме позначку «очікує».</p>}
    </>
  )
}
