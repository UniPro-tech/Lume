import { Button } from "@base-ui/react/button";
import { Monitor, Volume2 } from "lucide-react";
import type { ViewState } from "../api";
import { useReactions } from "../hooks/useReactions";
import { useRoom } from "../hooks/useRoom";
import { Danmaku } from "./Danmaku";
import { Audio, HostAnnouncement, ReactionBursts, Video } from "./Media";

function streamMessage(
  stream: ReturnType<typeof useRoom>,
  title: string | null,
) {
  if (stream.reconnecting) return "再接続中…";
  if (stream.joining) return "接続中…";
  if (!stream.connected) return "配信に接続できません";
  if (stream.audio.length > 0) return "音声配信中";
  return title ? "画面共有を待っています" : "次の発表を待っています";
}

export function ViewStream({ state }: { state: ViewState }) {
  const stream = useRoom(state.eventId, { viewOnly: true });
  const { room, screen, connected, joining, reconnecting } = stream;
  const reaction = useReactions(room, state.lastTalkId, connected);
  return (
    <>
      {screen ? (
        <Video track={screen} controls={false} />
      ) : connected && stream.hostMicOn && !state.talkTitle ? (
        <HostAnnouncement />
      ) : (
        <div className="grid max-w-[85%] justify-items-center gap-4 text-center">
          <Monitor size={42} className="text-white/60" />
          {state.talkTitle && (
            <h2 className="text-[clamp(1.25rem,3vw,3.5rem)] wrap-anywhere">
              {state.talkTitle}
            </h2>
          )}
          <p className="text-[clamp(0.9rem,1.5vw,2rem)] text-white/75">
            {streamMessage(stream, state.talkTitle)}
          </p>
          {!connected && !joining && !reconnecting && (
            <Button className="btn-primary" onClick={stream.connect}>
              再接続
            </Button>
          )}
        </div>
      )}
      {stream.audio.map((track) => (
        <Audio key={track.sid} track={track} />
      ))}
      {connected && stream.audio.length > 0 && !room.canPlaybackAudio && (
        <Button
          className="btn-primary absolute bottom-[5%] z-10"
          onClick={() => room.startAudio()}
        >
          <Volume2 size={18} />
          音声を再生する
        </Button>
      )}
      {connected && <Danmaku eventId={state.eventId} />}
      <ReactionBursts reaction={reaction} />
      <div className="pointer-events-none absolute top-[3vmin] left-[3vmin] flex max-w-[94%] items-center gap-[0.5em] rounded-lg bg-black/75 px-[0.7em] py-[0.4em] text-[clamp(0.875rem,1.6vw,2rem)]">
        <img className="size-[1.25em] shrink-0" src="/lume.svg" alt="" />
        <h1 className="wrap-anywhere">{state.eventName}</h1>
      </div>
    </>
  );
}
