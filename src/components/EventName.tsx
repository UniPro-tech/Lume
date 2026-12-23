import { Pencil } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { Venue } from "../api"
import type { Actions } from "../hooks/useVenue"
import { EVENT_NAME_LIMIT, eventName } from "../model"

export function useEventTitle(name: string) {
  useEffect(() => {
    const previous = document.title
    document.title = `Lume | ${name}`
    return () => {
      document.title = previous
    }
  }, [name])
}

export function EventName({ state, actions }: { state: Venue; actions: Actions }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(state.eventName)
  const [message, setMessage] = useState("")
  useEventTitle(state.eventName)

  return (
    <div className="flex min-w-0 flex-[1_1_13rem] items-center gap-1.5">
      <h1 className="text-[clamp(1.3rem,3vw,1.7rem)] wrap-anywhere">{state.eventName}</h1>
      {state.me.isHost && (
        <>
          <button
            type="button"
            className="btn-quiet shrink-0 text-muted"
            aria-label="大会名を編集"
            title="大会名を編集"
            disabled={actions.busy}
            onClick={() => {
              actions.reset()
              setMessage("")
              setDraft(state.eventName)
              dialog.current?.showModal()
            }}
          >
            <Pencil size={17} />
          </button>
          <dialog ref={dialog} aria-label="大会名を編集">
            <form
              className="grid gap-5"
              onSubmit={async (event) => {
                event.preventDefault()
                const result = eventName.safeParse(draft)
                if (!result.success) return setMessage(result.error.issues[0].message)
                setMessage("")
                if (await actions.run({ type: "rename", name: result.data }))
                  dialog.current?.close()
              }}
            >
              <h2>大会名を編集</h2>
              <label>
                大会名
                <input
                  required
                  maxLength={EVENT_NAME_LIMIT}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
              </label>
              {(message || actions.error) && <p role="alert">{message || actions.error}</p>}
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => dialog.current?.close()}>
                  キャンセル
                </button>
                <button type="submit" className="btn-primary" disabled={actions.busy}>
                  保存する
                </button>
              </div>
            </form>
          </dialog>
        </>
      )}
    </div>
  )
}
