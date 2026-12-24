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
import { useEffect, useRef } from "react";
import type { Venue } from "../api";
import { useDevices } from "../hooks/useDevices";
import { reactions, useReactions } from "../hooks/useReactions";
import { useRoom } from "../hooks/useRoom";
import type { Actions } from "../hooks/useVenue";
import { Audio, ReactionBursts, Video } from "./Media";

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
  state: Venue;
  actions: Actions;
  compact: boolean;
}) {
  const { me, talks } = state;
  const current = talks.find(
    (talk) => talk.status === "presenting" || talk.status === "called",
  );
  const active = current?.status === "presenting";
  const mine = current?.mine ? current : undefined;
  const target = talks.find((talk) => talk.id === state.lastTalkId);
  const stream = useRoom(state.eventId);
  const { room, connected, reconnecting, joining } = stream;
  const device = useDevices(room, mine, me.isHost, connected || reconnecting);
  const reaction = useReactions(room, state.lastTalkId, !compact && connected);
  const localScreen = device.privateScreen ?? device.liveScreen;
  const video = localScreen ?? stream.screen;
  const mic = device.privateMic ?? device.liveMic;
  const preparing = mine?.status === "called";
  const disabled = joining || actions.busy || device.busy;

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
          {device.liveMic && (
            <span className="tag bg-live-soft text-live">マイク配信中</span>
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
            <button
              type="button"
              className="btn-quiet"
              onClick={() => room.disconnect()}
            >
              退室
            </button>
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
                <h2>LT大会を開催中です</h2>
                <button
                  className="btn-primary"
                  type="button"
                  disabled={joining}
                  onClick={stream.connect}
                >
                  {joining ? "接続中…" : "配信に参加"}
                </button>
              </div>
            ) : video ? (
              <Video track={video} />
            ) : (
              <div className="grid justify-items-center gap-3 text-center">
                <Monitor size={40} />
                <p className="text-[#dad9d3]">
                  {active ? "画面共有を待っています" : "次の発表を待っています"}
                </p>
              </div>
            )}
            {connected && device.privateScreen && (
              <span className="absolute top-3.5 left-3.5 z-10 rounded-full bg-black/65 px-2.5 py-1 text-xs text-[#ffdf67]">
                プレビュー・自分のみ
              </span>
            )}
            <ReactionBursts reaction={reaction} />
          </div>
          {stream.error && <p role="alert">{stream.error}</p>}
          {connected && !room.canPlaybackAudio && (
            <button type="button" onClick={() => room.startAudio()}>
              <Volume2 size={16} />
              音声を再生する
            </button>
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
                  <h2>LT大会</h2>
                )}
              </div>
              {connected && (
                <button
                  className="btn-quiet shrink-0"
                  type="button"
                  onClick={() => room.disconnect()}
                >
                  退室
                </button>
              )}
            </div>
            {connected && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <small>
                  {target ? `${target.speaker} にリアクション` : "リアクション"}
                </small>
                <fieldset
                  aria-label="リアクション"
                  className="flex min-w-0 flex-wrap gap-1.5 sm:gap-2.5"
                >
                  {reactions.map(({ emoji, label, src }, i) => (
                    <button
                      type="button"
                      className="touch-manipulation rounded-full px-2 py-2 select-none active:bg-host-soft sm:px-2.5"
                      key={label}
                      title={label}
                      aria-label={label}
                      onClick={() => reaction.send(i)}
                    >
                      <img
                        className="size-5"
                        src={src}
                        alt={emoji}
                        draggable={false}
                      />
                    </button>
                  ))}
                </fieldset>
              </div>
            )}
            {connected && (mine || me.isHost) && (
              <div className="grid grid-cols-1 gap-3.5 border-t border-line pt-4">
                {preparing && (
                  <p>
                    指名されました。画面とマイクを確認してください。プレビューは発表開始と同時に配信されます。
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                  <select
                    className="max-w-[min(200px,100%)]"
                    aria-label="使用するマイク"
                    value={device.device}
                    disabled={!!mic || disabled}
                    onChange={(event) => device.setDevice(event.target.value)}
                  >
                    <option value="">既定のマイク</option>
                    {device.devices.map((input, i) => (
                      <option key={input.deviceId} value={input.deviceId}>
                        {input.label || `マイク ${i + 1}`}
                      </option>
                    ))}
                  </select>
                  {mine && (
                    <button
                      type="button"
                      disabled={disabled || (!preparing && !device.canShare)}
                      onClick={device.toggleScreen}
                    >
                      <MonitorUp size={17} />
                      {localScreen
                        ? "共有を停止"
                        : preparing
                          ? "画面を確認"
                          : "画面共有"}
                    </button>
                  )}
                  {mine && (!preparing || !device.liveMic) && (
                    <button
                      type="button"
                      disabled={disabled || (!preparing && !device.canSpeak)}
                      onClick={device.toggleMic}
                    >
                      {mic ? <Mic size={17} /> : <MicOff size={17} />}
                      {micLabel(preparing, !!mic)}
                    </button>
                  )}
                  {me.isHost && (!mine || preparing) && (
                    <button
                      type="button"
                      className={device.liveMic ? "btn-danger" : ""}
                      disabled={
                        disabled || !device.canSpeak || !!device.privateMic
                      }
                      onClick={device.toggleHostMic}
                    >
                      <Mic size={17} />
                      {device.liveMic ? "司会マイクをオフ" : "司会マイクをオン"}
                    </button>
                  )}
                  {mic instanceof LocalAudioTrack && <Level track={mic} />}
                </div>
                {device.liveMic && <small>マイク音声を配信中</small>}
                {device.privateMic && <small>マイク確認中（自分のみ）</small>}
                {device.error && <p role="alert">{device.error}</p>}
                {mine && preparing && (
                  <button
                    className="btn-primary"
                    type="button"
                    disabled={disabled}
                    onClick={async () => {
                      if (await actions.run({ type: "start", id: mine.id }))
                        device.publishPreview(mine.id);
                    }}
                  >
                    発表を開始
                  </button>
                )}
              </div>
            )}
            {mine?.status === "presenting" && (
              <button
                className="btn-danger"
                type="button"
                disabled={actions.busy}
                onClick={() => actions.run({ type: "finish", id: mine.id })}
              >
                発表を終了
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
