import { Button } from "@base-ui/react/button";
import { Popover } from "@base-ui/react/popover";
import { Link } from "@tanstack/react-router";
import { createAudioAnalyser, LocalAudioTrack } from "livekit-client";
import {
  Mic,
  MicOff,
  Monitor,
  MonitorUp,
  Radio,
  Users,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Danmaku } from "@/components/Danmaku";
import type { Event } from "../api";
import { useDevices } from "../hooks/useDevices";
import type { Actions } from "../hooks/useEvent";
import { reactions, useReactions } from "../hooks/useReactions";
import { useRoom } from "../hooks/useRoom";
import { Audio, HostAnnouncement, ReactionBursts, Video } from "./Media";
import { MicrophoneSelect } from "./MicrophoneSelect";

function ReactionBar({ onSend }: { onSend: (index: number) => void }) {
  const [open, setOpen] = useState(false);
  const [primary] = reactions;

  return (
    <div className="absolute right-3 bottom-3 z-20 flex items-center rounded-full border border-white/10 bg-black/60 p-1 shadow-lg backdrop-blur-md">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          className="group grid size-10 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-full border-0 bg-transparent p-0 text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white data-popup-open:bg-white/20"
          title="ほかのリアクション"
          aria-label="ほかのリアクション"
          openOnHover
          closeDelay={150}
        >
          <img
            className="size-6 select-none transition-transform duration-150 ease-out group-hover:-translate-y-0.5 group-active:translate-y-0 group-active:scale-90 motion-reduce:transform-none motion-reduce:transition-none"
            src={primary.src}
            alt=""
            draggable={false}
          />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner
            className="z-50"
            side="top"
            align="end"
            sideOffset={10}
          >
            <Popover.Popup
              className="rounded-full border border-white/10 bg-black/60 p-1 shadow-lg backdrop-blur-md flex max-w-[min(15rem,calc(100vw-1rem))] origin-(--transform-origin) flex-wrap justify-center gap-0.5 rounded-3xl transition-[opacity,scale] duration-150 data-ending-style:scale-90 data-ending-style:opacity-0 data-starting-style:scale-90 data-starting-style:opacity-0 motion-reduce:transition-none"
              aria-label="リアクションを選択"
              onMouseLeave={() => setOpen(false)}
            >
              {reactions.map(({ label, src }, index) => (
                <Popover.Close
                  className="group grid size-10 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-full border-0 bg-transparent p-0 text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white"
                  key={label}
                  title={label}
                  aria-label={label}
                  onClick={() => onSend(index)}
                >
                  <img
                    className="size-6 select-none transition-transform duration-150 ease-out group-hover:-translate-y-0.5 group-active:translate-y-0 group-active:scale-90 motion-reduce:transform-none motion-reduce:transition-none"
                    src={src}
                    alt=""
                    draggable={false}
                  />
                </Popover.Close>
              ))}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

function Level({ track }: { track: LocalAudioTrack }) {
  const meter = useRef<HTMLMeterElement>(null);
  useEffect(() => {
    const analyser = createAudioAnalyser(track);
    const timer = setInterval(() => {
      if (meter.current) meter.current.value = analyser.calculateVolume();
    }, 80);
    return () => {
      clearInterval(timer);
      void analyser.cleanup();
    };
  }, [track]);
  return <meter ref={meter} aria-label="マイク入力レベル" min={0} max={0.3} />;
}

function micLabel(preparing: boolean, enabled: boolean) {
  if (preparing) return enabled ? "確認を停止" : "マイクを確認";
  return enabled ? "マイクをオフ" : "マイクをオン";
}

export function Stage({
  state,
  actions,
  compact,
}: {
  state: Event;
  actions: Actions;
  compact: boolean;
}) {
  const { me, talks } = state;
  const current = talks.find(
    (talk) => talk.status === "presenting" || talk.status === "called",
  );
  const active = current?.status === "presenting";
  const mine = current?.mine ? current : undefined;
  const hostCanShare = me.isHost && !current;
  const stream = useRoom(state.eventId);
  const { room, connected, reconnecting, joining } = stream;
  const device = useDevices(
    room,
    mine,
    me.isHost,
    connected || reconnecting,
    hostCanShare,
  );
  const reaction = useReactions(room, state.lastTalkId, !compact && connected);
  const localScreen = device.privateScreen ?? device.liveScreen;
  const video = localScreen ?? stream.screen;
  const mic = device.privateMic ?? device.liveMic;
  const preparing = mine?.status === "called";
  const disabled = joining || actions.busy || device.busy;
  const hostMicOn = stream.hostMicOn || (me.isHost && !!device.liveMic);
  const voiceOnly = !active && hostMicOn;

  if (compact && !connected && !reconnecting && !joining) return null;
  return (
    <>
      {stream.audio.map((track) => (
        <Audio key={track.sid} track={track} />
      ))}
      {compact ? (
        <aside className="panel flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
          <Radio size={18} className="text-live" />
          <strong>
            {connected
              ? "配信に参加中"
              : reconnecting
                ? "再接続中…"
                : "接続中…"}
          </strong>
          <span className="max-w-full truncate text-muted">
            {state.eventName}
          </span>
          {device.liveMic && (
            <span className="tag bg-live-soft text-live">マイク配信中</span>
          )}
          {connected && me.isHost && device.liveMic && (
            <Button
              className="btn-danger"
              disabled={device.busy}
              onClick={device.toggleHostMic}
            >
              <MicOff size={16} />
              司会マイクをオフ
            </Button>
          )}
          {device.liveScreen && (
            <span className="tag bg-live-soft text-live">画面共有中</span>
          )}
          {(device.privateMic || device.privateScreen) && (
            <span className="tag">プレビュー中</span>
          )}
          <Link
            to="/live"
            className="ml-auto font-semibold underline underline-offset-4"
          >
            配信に戻る
          </Link>
          {connected && (
            <Button className="btn-quiet" onClick={() => room.disconnect()}>
              退室
            </Button>
          )}
        </aside>
      ) : (
        <section className="panel">
          <div className="relative grid aspect-video place-items-center overflow-hidden bg-[#20201e] text-white">
            {connected && (
              <span
                role="status"
                aria-label="参加人数"
                className="absolute top-3.5 right-3.5 z-10 flex items-center gap-2 rounded-full bg-black/65 px-2.5 py-1 text-xs"
              >
                <Users size={14} />
                {room.remoteParticipants.size + 1}人
              </span>
            )}
            {reconnecting ? (
              <p className="text-[#dad9d3]">再接続中…</p>
            ) : !connected ? (
              <div className="grid justify-items-center gap-3 text-center">
                <Radio size={38} />
                <h2>LTイベントを開催中です</h2>
                {me.isHost && (
                  <p className="px-3 text-sm text-white/80">
                    参加後に司会マイクで挨拶できます。
                  </p>
                )}
                <Button
                  className="btn-primary"
                  disabled={joining}
                  onClick={stream.connect}
                >
                  {joining ? "接続中…" : "配信に参加"}
                </Button>
              </div>
            ) : video ? (
              <Video track={video} />
            ) : voiceOnly ? (
              <HostAnnouncement name={state.schedule?.hostName} />
            ) : active && (stream.audio.length > 0 || device.liveMic) ? (
              <div className="grid justify-items-center gap-3">
                <Mic size={40} />
                <p className="text-white/80">音声配信中</p>
              </div>
            ) : (
              <div className="grid justify-items-center gap-3 text-center">
                <Monitor size={40} />
                <p className="text-[#dad9d3]">
                  {active ? "画面共有を待っています" : "次の発表を待っています"}
                </p>
              </div>
            )}
            {connected && <Danmaku eventId={state.eventId} />}
            {connected && <ReactionBar onSend={reaction.send} />}
            {connected && device.privateScreen && (
              <span className="absolute top-3.5 left-3.5 z-10 rounded-full bg-black/65 px-2.5 py-1 text-xs text-[#ffdf67]">
                プレビュー・自分のみ
              </span>
            )}
            <ReactionBursts reaction={reaction} />
          </div>
          {stream.error && <p role="alert">{stream.error}</p>}
          {connected && !room.canPlaybackAudio && (
            <Button onClick={() => room.startAudio()}>
              <Volume2 size={16} />
              音声を再生する
            </Button>
          )}
          <div className="grid gap-3.5 p-3 wrap-anywhere sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                {current ? (
                  <>
                    <small>
                      {active ? "発表中" : "指名済み"}　{current.speaker}
                    </small>
                    <h2>{current.title}</h2>
                  </>
                ) : (
                  <h2>
                    {me.isHost && connected ? "司会マイク" : state.eventName}
                  </h2>
                )}
              </div>
              {connected && (
                <Button
                  className="btn-quiet shrink-0"
                  onClick={() => room.disconnect()}
                >
                  退室
                </Button>
              )}
            </div>
            {connected && (mine || me.isHost) && (
              <div className="grid grid-cols-1 gap-3.5 border-t border-line pt-4">
                {hostCanShare && !device.liveMic && !device.liveScreen && (
                  <p className="text-sm">
                    指名中の登壇者がいない時は、司会者も画面共有できます。マイクをオンにすると、視聴者に音声が届きます。
                  </p>
                )}
                {preparing && (
                  <p>
                    指名されました。画面とマイクを確認してください。プレビューは発表開始と同時に配信されます。
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                  <MicrophoneSelect
                    devices={device.devices}
                    value={device.device}
                    onValueChange={device.setDevice}
                    disabled={!!mic || disabled}
                  />
                  {(mine || hostCanShare) && (
                    <Button
                      disabled={disabled || (!preparing && !device.canShare)}
                      onClick={device.toggleScreen}
                    >
                      <MonitorUp size={17} />
                      {localScreen
                        ? "共有を停止"
                        : preparing
                          ? "画面を確認"
                          : "画面共有"}
                    </Button>
                  )}
                  {mine && (!preparing || !device.liveMic) && (
                    <Button
                      disabled={disabled || (!preparing && !device.canSpeak)}
                      onClick={device.toggleMic}
                    >
                      {mic ? <Mic size={17} /> : <MicOff size={17} />}
                      {micLabel(preparing, !!mic)}
                    </Button>
                  )}
                  {me.isHost && (!mine || preparing) && (
                    <Button
                      className={device.liveMic ? "btn-danger" : "btn-primary"}
                      disabled={
                        disabled || !device.canSpeak || !!device.privateMic
                      }
                      onClick={device.toggleHostMic}
                    >
                      {device.liveMic ? (
                        <MicOff size={17} />
                      ) : (
                        <Mic size={17} />
                      )}
                      {device.liveMic ? "司会マイクをオフ" : "司会マイクをオン"}
                    </Button>
                  )}
                  {mic instanceof LocalAudioTrack && <Level track={mic} />}
                </div>
                {device.liveMic && <small>マイク音声を配信中</small>}
                {device.privateMic && <small>マイク確認中（自分のみ）</small>}
                {device.error && <p role="alert">{device.error}</p>}
                {mine && preparing && (
                  <Button
                    className="btn-primary"
                    disabled={disabled}
                    onClick={async () => {
                      if (await actions.run({ type: "start", id: mine.id }))
                        device.publishPreview(mine.id);
                    }}
                  >
                    発表を開始
                  </Button>
                )}
              </div>
            )}
            {mine?.status === "presenting" && (
              <Button
                className="btn-danger"
                disabled={actions.busy}
                onClick={() => actions.run({ type: "finish", id: mine.id })}
              >
                発表を終了
              </Button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
