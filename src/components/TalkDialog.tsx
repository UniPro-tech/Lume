import { useEffect, useRef, useState } from "react"
import { useActions, useHall } from "../hooks/useVenue"
import { DESCRIPTION_LIMIT, isPending, LINK_LIMIT, TITLE_LIMIT, talkFields } from "../model"

export function TalkDialog({ talkId, onClose }: { talkId?: string; onClose: () => void }) {
  const { state } = useHall()
  const { run, busy, error } = useActions(state.eventId)
  const dialog = useRef<HTMLDialogElement>(null)
  const [message, setMessage] = useState("")
  const talk = state.talks.find((item) => item.id === talkId)
  const heading = talkId ? "登壇登録を編集" : "登壇登録"

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  function close() {
    dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      aria-label={heading}
      className="max-h-[90dvh] max-w-xl overflow-y-auto p-5 sm:p-6"
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault()
      }}
    >
      <h2 className="mb-5">{heading}</h2>
      {talkId && (!talk?.mine || !isPending(talk.status)) ? (
        <div className="grid gap-5">
          <p role="alert">この登壇登録は編集できません。</p>
          <button type="button" className="justify-self-end" onClick={close}>
            閉じる
          </button>
        </div>
      ) : (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (busy) return
            const fields = talkFields.safeParse(
              Object.fromEntries(new FormData(event.currentTarget)),
            )
            if (!fields.success) return setMessage(fields.error.issues[0].message)
            setMessage("")
            const saved = await run(
              talkId
                ? { type: "edit", id: talkId, fields: fields.data }
                : { type: "register", fields: fields.data },
            )
            if (saved) close()
          }}
        >
          <fieldset className="grid min-w-0 gap-5" disabled={busy}>
            <label>
              発表タイトル
              <input
                className="font-normal"
                name="title"
                required
                maxLength={TITLE_LIMIT}
                defaultValue={talk?.title}
              />
            </label>
            <label>
              <span>
                発表概要 <small>任意</small>
              </span>
              <textarea
                className="font-normal"
                rows={4}
                name="description"
                maxLength={DESCRIPTION_LIMIT}
                defaultValue={talk?.description}
              />
            </label>
            <label>
              <span>
                関連リンク <small>任意</small>
              </span>
              <input
                className="font-normal"
                name="link"
                type="url"
                maxLength={LINK_LIMIT}
                placeholder="https://"
                defaultValue={talk?.link}
              />
            </label>
            {(message || error) && <p role="alert">{message || error}</p>}
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={close}>
                キャンセル
              </button>
              <button type="submit" className="btn-primary">
                {talkId ? "保存する" : "登録する"}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </dialog>
  )
}
