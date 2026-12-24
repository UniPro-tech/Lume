import { createFileRoute, Link, useLocation } from "@tanstack/react-router"
import { useState } from "react"
import { z } from "zod"
import { useHall } from "../../hooks/useVenue"
import { DESCRIPTION_LIMIT, isPending, LINK_LIMIT, TITLE_LIMIT, talkFields } from "../../model"

export const Route = createFileRoute("/_hall/register")({
  validateSearch: z.object({ edit: z.string().optional().catch("") }),
  component: RegisterPage,
})

function RegisterPage() {
  const { state, actions } = useHall()
  const { edit } = Route.useSearch()
  const navigate = Route.useNavigate()
  const back = useLocation({ select: (location) => (location.state.fromLive ? "/live" : "/venue") })
  const [message, setMessage] = useState("")
  const talk = state.talks.find((item) => item.id === edit)
  if (edit !== undefined && (!talk?.mine || !isPending(talk.status))) {
    return (
      <section className="panel grid justify-items-center gap-4 p-8">
        <p>この登壇登録は編集できません。</p>
        <Link to={back} replace className="underline">
          戻る
        </Link>
      </section>
    )
  }
  return (
    <section className="panel mx-auto w-full max-w-xl p-5 sm:p-7">
      <form
        key={edit ?? "new"}
        className="grid gap-5"
        onSubmit={async (event) => {
          event.preventDefault()
          const fields = talkFields.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
          if (!fields.success) return setMessage(fields.error.issues[0].message)
          setMessage("")
          const saved = await actions.run(
            talk
              ? { type: "edit", id: talk.id, fields: fields.data }
              : { type: "register", fields: fields.data },
          )
          if (saved) await navigate({ to: back, replace: true })
        }}
      >
        <h2>{talk ? "登壇登録を編集" : "登壇登録"}</h2>
        <label className="grid gap-1.5 text-sm font-semibold">
          発表タイトル
          <input
            className="font-normal"
            name="title"
            required
            maxLength={TITLE_LIMIT}
            defaultValue={talk?.title}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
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
        <label className="grid gap-1.5 text-sm font-semibold">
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
        {message && <p role="alert">{message}</p>}
        <div className="flex items-center justify-between gap-2">
          <Link to={back} replace className="text-sm font-semibold text-muted hover:text-ink">
            キャンセル
          </Link>
          <button type="submit" className="btn-primary" disabled={actions.busy}>
            {talk ? "保存する" : "登録する"}
          </button>
        </div>
      </form>
    </section>
  )
}
