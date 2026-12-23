import { createFileRoute, Navigate } from "@tanstack/react-router"
import { Monitor, Volume2 } from "lucide-react"
import type { Venue } from "../api"
import { Loading } from "../components/Account"
import { Danmaku } from "../components/Danmaku"
import { useEventTitle } from "../components/EventName"
import { Audio, ReactionBursts, Video } from "../components/Media"
import { useReactions } from "../hooks/useReactions"
import { useRoom } from "../hooks/useRoom"
import { useVenue } from "../hooks/useVenue"

export const Route = createFileRoute("/view")({ component: ViewPage })

function ViewPage() {
  const query = useVenue()
  if (!query.data) return <Loading query={query} />
  const { state } = query.data
  if (!state) return <Navigate to="/login" search={{ next: "/view" }} replace />
  return <Display key={state.eventId} state={state} />
}

function Display({ state }: { state: Venue }) {
  useEventTitle(state.eventName)
  return (
    <main className="fixed inset-0 isolate grid place-items-center overflow-hidden bg-black text-white">
      {state.live ? (
        <Stream state={state} />
      ) : (
        <div className="grid justify-items-center gap-5 px-8 text-center">
          <img src="/lume.svg" alt="" className="size-16" />
          <h1 className="text-[clamp(1.5rem,4vw,4rem)] wrap-anywhere">{state.eventName}</h1>
          <p className="text-[clamp(0.95rem,1.6vw,2rem)] text-white/70">配信開始をお待ちください</p>
        </div>
      )}
    </main>
  )
}

function Stream({ state }: { state: Venue }) {
  const stream = useRoom(state.eventId, { viewOnly: true })
  const { room, screen, connected, joining, reconnecting } = stream
  const reaction = useReactions(room, state.lastTalkId, connected)
  const talk = state.talks.find((item) => item.status === "presenting")
  return (
    <>
      {screen ? (
        <Video track={screen} controls={false} />
      ) : (
        <div className="grid max-w-[85%] justify-items-center gap-4 text-center">
          <Monitor size={42} className="text-white/60" />
          {talk && <h2 className="text-[clamp(1.25rem,3vw,3.5rem)] wrap-anywhere">{talk.title}</h2>}
          <p className="text-[clamp(0.9rem,1.5vw,2rem)] text-white/75">
            {reconnecting
              ? "再接続中…"
              : joining
                ? "接続中…"
                : !connected
                  ? "配信に接続できません"
                  : talk
                    ? "画面共有を待っています"
                    : "次の発表を待っています"}
          </p>
          {!connected && !joining && !reconnecting && (
            <button type="button" className="btn-primary" onClick={stream.connect}>
              再接続
            </button>
          )}
        </div>
      )}
      {stream.audio.map((track) => (
        <Audio key={track.sid} track={track} />
      ))}
      {connected && <Danmaku eventId={state.eventId} />}
      <ReactionBursts reaction={reaction} />
      <div className="pointer-events-none absolute top-[3vmin] left-[3vmin] flex max-w-[94%] items-center gap-[0.5em] rounded-lg bg-black/75 px-[0.7em] py-[0.4em] text-[clamp(0.875rem,1.6vw,2rem)]">
        <img className="size-[1.25em] shrink-0" src="/lume.svg" alt="" />
        <h1 className="wrap-anywhere">{state.eventName}</h1>
      </div>
      {connected && !room.canPlaybackAudio && (
        <button
          type="button"
          className="btn-primary absolute bottom-6"
          onClick={() => room.startAudio()}
        >
          <Volume2 size={18} /> 音声を再生する
        </button>
      )}
    </>
  )
}
