import { Act } from './Act'
import { Finder } from './Finder'
import type { Graph } from './graph'
import { useSection } from './page'

interface RelativeAnchorProps {
  graph: Graph
  pick: (id: string) => void
}
/** Whose relative it is. Another person takes the middle of the small tree. */
export function RelativeAnchor({ graph, pick }: RelativeAnchorProps) {
  const { open, button, edit, close } = useSection()
  if (!open)
    return (
      <Act ref={button} sign="edit" className="quiet" onClick={edit}>
        Це родич іншої людини
      </Act>
    )
  return (
    <Finder
      graph={graph}
      people={[...graph.values()]}
      close={close}
      pick={(id) => {
        pick(id)
        close()
      }}
    />
  )
}
