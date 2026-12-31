import { useContext, useLayoutEffect } from 'react'
import { SceneContext } from './Wood'
function EvidenceFocus() {
  const scene = useContext(SceneContext)
  useLayoutEffect(() => {
    scene.evidence(true)
    return () => {
      scene.evidence(false)
    }
  }, [scene])
  return null
}
import { useEffect, useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Dialog } from '#/design-system/kit'
import { getBrowserClient } from '../auth/browser-client'
import { useMember } from './member'
import { media } from './records'
import type { citations } from './records'

type FileRow = Awaited<ReturnType<typeof media>>[number]
type Citation = Awaited<ReturnType<typeof citations>>[number]

function FileView({ blob }: { blob: Blob }) {
  const [url, set] = useState<string>()
  useEffect(() => {
    const link = URL.createObjectURL(blob)
    set(link)
    return () => {
      URL.revokeObjectURL(link)
    }
  }, [blob])
  if (!url) return null
  return /^image\/(png|jpeg|webp|gif)$/.test(blob.type) ? (
    <img src={url} alt="Архівне зображення" />
  ) : (
    <a href={url} download>
      Зберегти файл
    </a>
  )
}

export function FileLink({ file }: { file: FileRow }) {
  const load = useMutation({
    gcTime: 0,
    mutationFn: async (path: string) => {
      const { data, error } = await getBrowserClient().storage.from('family-archive').download(path)
      if (error) throw new Error('Download failed')
      return data
    },
  })
  const path = file.object_path
  return (
    <section>
      {file.title ?? file.original_reference ?? file.id}
      {path ? (
        <button
          disabled={load.isPending}
          onClick={() => {
            load.mutate(path)
          }}
        >
          {load.isPending ? 'Завантаження…' : 'Відкрити файл'}
        </button>
      ) : (
        <p>Файл не прикріплено</p>
      )}
      {load.isError && <p role="alert">Файл недоступний</p>}
      {load.data && <FileView blob={load.data} />}
    </section>
  )
}

export function SourceFiles({ id }: { id: string }) {
  const { userId } = useMember()
  const q = useQuery({
    queryKey: ['source-files', userId, id],
    queryFn: ({ signal }) => media(signal, 'source_id', id),
    retry: false,
  })
  if (q.isError) return <p role="alert">Медіа недоступні</p>
  if (!q.data) return <p>Завантаження…</p>
  return q.data.length ? q.data.map((f) => <FileLink key={f.id} file={f} />) : <p>Без вкладень</p>
}

export function Evidence({ row }: { row: Citation }) {
  const s = row.sources
  return (
    <Dialog title={[s?.title ?? 'Цитата', row.page, row.id].filter(Boolean).join(' · ')}>
      <p>
        {s?.author} {s?.publication}
      </p>
      <p>{s?.notes}</p>
      <p>{row.page ?? 'Сторінку не зазначено'}</p>
      <EvidenceFocus />
      <blockquote>{row.source_text ?? 'Текст відсутній'}</blockquote>
      <p>{row.notes}</p>
      {row.source_id && <SourceFiles id={row.source_id} />}
    </Dialog>
  )
}
