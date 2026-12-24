import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  ListOrdered,
  Mic,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import { useState } from "react"
import { useHall } from "../hooks/useVenue"
import { isPending } from "../model"
import { TalkDialog } from "./TalkDialog"

const labels = { waiting: "登壇待ち", called: "指名済み", presenting: "発表中", done: "発表済み" }

export function TalkList() {
  const { state, actions } = useHall()
  const [editor, setEditor] = useState<{ talkId?: string }>()
  const { talks, me, live } = state
  const queue = talks.filter((talk) => isPending(talk.status))
  const active = talks.some((talk) => talk.status === "presenting")
  const { run, busy } = actions
  return (
    <section className="panel col-span-full">
      <div className="panel-heading flex-wrap gap-2">
        <h2 className="flex items-center gap-1.5 text-base sm:gap-2.5 sm:text-lg">
          <ListOrdered size={21} /> 登壇リスト <span className="tag">{talks.length}</span>
        </h2>
        <button
          type="button"
          className="btn-primary shrink-0 gap-1.5 text-sm"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => setEditor({})}
        >
          <Plus size={17} />
          登壇登録
        </button>
      </div>
      {talks.length === 0 && (
        <div className="grid justify-items-center gap-1.5 px-4 py-19 text-center text-[#898980]">
          <Mic size={30} />
          <p className="mt-1.5 font-semibold text-[#4c4c45]">まだ登壇者がいません</p>
          <small>「登壇登録」から発表を追加できます。</small>
        </div>
      )}
      <ol className="divide-y divide-line">
        {talks.map((talk, index) => {
          const { id, title, speaker, status, link, description, mine } = talk
          const pending = isPending(status)
          const called = status === "called"
          return (
            <li
              key={id}
              data-status={status}
              className="group flex flex-wrap items-start gap-3 p-4.5 data-[status=called]:bg-[#fffcef] data-[status=done]:bg-[#fcfcfb] data-[status=done]:text-muted lg:flex-nowrap lg:gap-4.5 lg:px-6 lg:py-5.5"
            >
              <span className="font-semibold text-[#9d9b90] tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1 wrap-anywhere">
                <div className="mb-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                  <span className="tag group-data-[status=called]:bg-host-soft group-data-[status=called]:text-host group-data-[status=presenting]:bg-live-soft group-data-[status=presenting]:text-live">
                    {labels[status]}
                  </span>
                  <span>
                    {speaker}
                    {mine && "（自分）"}
                  </span>
                </div>
                <h3>{title}</h3>
                {description && <p className="mt-1 text-sm whitespace-pre-wrap">{description}</p>}
                {link && (
                  <a
                    className="inline-flex items-center gap-1 text-sm text-[#735613] underline"
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                  >
                    関連リンク <ExternalLink size={13} />
                  </a>
                )}
              </div>
              <div className="flex w-full flex-wrap items-center justify-end gap-1.5 self-center empty:hidden lg:w-auto [&_button]:p-2 [&_button]:text-sm [&_svg]:size-4">
                {pending && me.isHost && (
                  <>
                    <button
                      type="button"
                      title="上へ"
                      aria-label="上へ"
                      disabled={busy || queue[0] === talk}
                      onClick={() => run({ type: "move", id, direction: "up" })}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      type="button"
                      title="下へ"
                      aria-label="下へ"
                      disabled={busy || queue.at(-1) === talk}
                      onClick={() => run({ type: "move", id, direction: "down" })}
                    >
                      <ArrowDown />
                    </button>
                  </>
                )}
                {pending && mine && (
                  <button
                    type="button"
                    aria-label="編集"
                    title="編集"
                    aria-haspopup="dialog"
                    disabled={busy}
                    onClick={() => setEditor({ talkId: id })}
                  >
                    <Pencil />
                  </button>
                )}
                {pending && (mine || me.isHost) && (
                  <button
                    type="button"
                    aria-label="登録を削除"
                    title="登録を削除"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`「${title}」の登壇登録を削除しますか？`))
                        run({ type: "cancel", id })
                    }}
                  >
                    <Trash2 />
                  </button>
                )}
                {live && me.isHost && pending && !active && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run({ type: called ? "uncall" : "call", id })}
                  >
                    {called ? "指名解除" : "指名する"}
                  </button>
                )}
                {me.isHost && !mine && status === "presenting" && (
                  <button
                    className="btn-danger"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm("この発表を強制終了しますか？"))
                        run({ type: "finish", id })
                    }}
                  >
                    強制終了
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {editor && <TalkDialog talkId={editor.talkId} onClose={() => setEditor(undefined)} />}
    </section>
  )
}
