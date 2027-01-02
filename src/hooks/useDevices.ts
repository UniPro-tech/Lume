import {
  createLocalAudioTrack,
  createLocalScreenTracks,
  type LocalTrack,
  type Room,
  Track,
  TrackEvent,
} from "livekit-client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Talk } from "../api";

const mic = Track.Source.Microphone;
const screen = Track.Source.ScreenShare;

function permitted(room: Room, source: Track.Source) {
  const permissions = room.localParticipant.permissions;
  return (
    permissions?.canPublish &&
    permissions.canPublishSources.includes(Track.sourceToProto(source))
  );
}

// プレビュー用のトラックは本人の開始操作とサーバーからの権限通知の両方を待つ。
export function useDevices(
  room: Room,
  talk: Talk | undefined,
  host: boolean,
  joined: boolean,
  hostCanShare: boolean,
) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [device, setDevice] = useState("");
  const [error, setError] = useState("");
  const [starting, setStarting] = useState<string>();
  const [busy, setBusy] = useState(false);
  const preview = useRef(new Map<Track.Source, LocalTrack>());
  const [, refresh] = useReducer((v) => v + 1, 0);
  const participant = room.localParticipant;
  const canShare = permitted(room, screen);
  const called = talk?.status === "called";
  const presenting = talk?.status === "presenting";
  const wasPresenting = useRef(presenting);
  const talkId = talk?.id;
  const generation = useRef(0);

  const enumerate = useCallback(async () => {
    const current = generation.current;
    try {
      const inputs = await navigator.mediaDevices?.enumerateDevices();
      if (generation.current !== current) return;
      const microphones =
        inputs?.filter((d) => d.kind === "audioinput" && d.deviceId) ?? [];
      setDevices(microphones);
      setDevice((id) =>
        microphones.some((mic) => mic.deviceId === id) ? id : "",
      );
    } catch {
      if (generation.current === current)
        setError("マイク一覧を取得できません");
    }
  }, []);

  // デバイス選択中にも退室や指名変更が起こる。前の操作の完了を次の発表に反映しない。
  useEffect(() => {
    setStarting(undefined);
    setBusy(false);
    setError("");
    refresh();
    if (!joined || (!talkId && !host)) return;
    const tracks = preview.current;
    void enumerate();
    navigator.mediaDevices?.addEventListener("devicechange", enumerate);
    return () => {
      navigator.mediaDevices?.removeEventListener("devicechange", enumerate);
      generation.current++;
      for (const track of tracks.values()) track.stop();
      tracks.clear();
    };
  }, [joined, host, talkId, enumerate]);

  // 発表終了時に画面を停止。司会が発表外から始めた共有は指名者不在なら残す。
  useEffect(() => {
    if (!joined) return;
    const presentationEnded = wasPresenting.current && !presenting;
    wasPresenting.current = presenting;
    const keepHostScreen =
      host && hostCanShare && canShare && !presentationEnded;
    for (const source of [screen, mic]) {
      const track = participant.getTrackPublication(source)?.track;
      if (
        track &&
        !presenting &&
        !(host && source === mic) &&
        !(source === screen && keepHostScreen)
      ) {
        track.stop();
        void participant.unpublishTrack(track);
      }
    }
  }, [presenting, joined, host, hostCanShare, canShare, participant]);

  const publish = useCallback(
    async (track: LocalTrack) => {
      const current = generation.current;
      try {
        await participant.publishTrack(track, { source: track.source });
        if (generation.current !== current) {
          track.stop();
          await participant.unpublishTrack(track);
        }
      } catch {
        track.stop();
        if (generation.current === current)
          setError(
            "配信を開始できませんでした。画面またはマイクをもう一度選択してください。",
          );
      }
    },
    [participant],
  );

  useEffect(() => {
    if (!canShare || !presenting || !talkId || starting !== talkId) return;
    const tracks = Array.from(preview.current.values());
    preview.current.clear();
    setStarting(undefined);
    if (!tracks.length) return;
    const current = generation.current;
    setBusy(true);
    void Promise.all(tracks.map(publish)).finally(() => {
      if (generation.current === current) setBusy(false);
    });
  }, [canShare, presenting, starting, talkId, publish]);

  async function toggle(source: Track.Source, localOnly: boolean) {
    const current = generation.current;
    setError("");
    setBusy(true);
    try {
      const previewTrack = preview.current.get(source);
      if (previewTrack) {
        preview.current.delete(source);
        previewTrack.stop();
        refresh();
        return;
      }
      const live = participant.getTrackPublication(source)?.track;
      if (live) {
        live.stop();
        await participant.unpublishTrack(live);
        return;
      }
      const track =
        source === mic
          ? await createLocalAudioTrack({ deviceId: device || undefined })
          : (await createLocalScreenTracks({ audio: false }))[0];
      if (generation.current !== current) {
        track.stop();
        return;
      }
      if (source === mic) void enumerate();
      if (!localOnly) return await publish(track);
      preview.current.set(source, track);
      refresh();
      track.once(TrackEvent.Ended, () => {
        if (preview.current.get(source) !== track) return;
        preview.current.delete(source);
        refresh();
      });
    } catch {
      if (generation.current === current)
        setError(
          "デバイスを使用できません。ブラウザの許可と選択内容をご確認ください。",
        );
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }
  return {
    devices,
    device,
    setDevice,
    error,
    busy,
    liveMic: participant.getTrackPublication(mic)?.track,
    liveScreen: participant.getTrackPublication(screen)?.track,
    privateMic: preview.current.get(mic),
    privateScreen: preview.current.get(screen),
    canShare,
    canSpeak: permitted(room, mic),
    toggleMic: () => toggle(mic, called),
    toggleScreen: () => toggle(screen, called),
    toggleHostMic: () => toggle(mic, false),
    publishPreview: setStarting,
  };
}
