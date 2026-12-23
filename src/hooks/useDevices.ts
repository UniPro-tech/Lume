import {
  createLocalAudioTrack,
  createLocalScreenTracks,
  type LocalTrack,
  type Room,
  Track,
  TrackEvent,
} from "livekit-client"
import { useCallback, useEffect, useRef, useState } from "react"
import type { Talk } from "../api"

const mic = Track.Source.Microphone
const screen = Track.Source.ScreenShare

function permitted(room: Room, source: Track.Source) {
  const permissions = room.localParticipant.permissions
  return (
    permissions?.canPublish && permissions.canPublishSources.includes(Track.sourceToProto(source))
  )
}

// プレビュー用のトラックは本人の開始操作とサーバーからの権限通知の両方を待つ。
export function useDevices(room: Room, talk: Talk | undefined, host: boolean, joined: boolean) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [device, setDevice] = useState("")
  const [error, setError] = useState("")
  const [starting, setStarting] = useState<string>()
  const [busy, setBusy] = useState(false)
  const preview = useRef(new Map<Track.Source, LocalTrack>())
  const [, render] = useState(0)
  const participant = room.localParticipant
  const canShare = permitted(room, screen)
  const called = talk?.status === "called"
  const presenting = talk?.status === "presenting"
  const talkId = talk?.id
  const generation = useRef(0)

  const enumerate = useCallback(async () => {
    const inputs = await navigator.mediaDevices?.enumerateDevices()
    setDevices(inputs?.filter((d) => d.kind === "audioinput" && d.deviceId) ?? [])
  }, [])

  useEffect(() => {
    if (!joined || (!talkId && !host)) return
    void enumerate().catch(() => setError("マイク一覧を取得できません"))
    navigator.mediaDevices?.addEventListener("devicechange", enumerate)
    return () => navigator.mediaDevices?.removeEventListener("devicechange", enumerate)
  }, [joined, host, talkId, enumerate])

  useEffect(() => {
    const tracks = preview.current
    generation.current++
    setStarting(undefined)
    setError("")
    if (!joined || !talkId) render((v) => v + 1)
    return () => {
      generation.current++
      for (const track of tracks.values()) track.stop()
      tracks.clear()
    }
  }, [talkId, joined])

  // 発表終了時に画面を停止。司会の公開中のマイクはそのまま残す。
  useEffect(() => {
    if (!joined) return
    for (const source of [screen, mic]) {
      const track = participant.getTrackPublication(source)?.track
      if (track && !presenting && !(host && source === mic)) {
        track.stop()
        void participant.unpublishTrack(track)
      }
    }
  }, [presenting, joined, host, participant])

  const publish = useCallback(
    async (track: LocalTrack) => {
      try {
        await participant.publishTrack(track, { source: track.source })
      } catch {
        track.stop()
        setError("配信を開始できませんでした。画面またはマイクをもう一度選択してください。")
      }
    },
    [participant],
  )

  useEffect(() => {
    if (!canShare || !presenting || !talkId || starting !== talkId) return
    const tracks = Array.from(preview.current.values())
    preview.current.clear()
    setStarting(undefined)
    for (const track of tracks) void publish(track)
  }, [canShare, presenting, starting, talkId, publish])

  async function toggle(source: Track.Source, localOnly: boolean) {
    const current = generation.current
    setError("")
    setBusy(true)
    try {
      const pending = preview.current.get(source)
      if (pending) {
        pending.stop()
        preview.current.delete(source)
        return
      }
      const live = participant.getTrackPublication(source)?.track
      if (live) {
        live.stop()
        await participant.unpublishTrack(live)
        return
      }
      const track =
        source === mic
          ? await createLocalAudioTrack({ deviceId: device || undefined })
          : (await createLocalScreenTracks({ audio: false }))[0]
      if (generation.current !== current) {
        track.stop()
        return
      }
      if (source === mic) void enumerate().catch(() => {})
      if (!localOnly) return await publish(track)
      preview.current.set(source, track)
      track.once(TrackEvent.Ended, () => {
        if (preview.current.get(source) === track) preview.current.delete(source)
        render((v) => v + 1)
      })
    } catch {
      setError("デバイスを使用できません。ブラウザの許可と選択内容をご確認ください。")
    } finally {
      setBusy(false)
    }
  }
  const liveMic = participant.getTrackPublication(mic)?.track
  const privateMic = preview.current.get(mic)
  return {
    devices,
    device,
    setDevice,
    error,
    busy,
    liveMic,
    privateMic,
    canShare,
    canSpeak: permitted(room, mic),
    localScreen: preview.current.get(screen) ?? participant.getTrackPublication(screen)?.track,
    toggleMic: () => toggle(mic, called),
    toggleScreen: () => toggle(screen, called),
    toggleHostMic: () => toggle(mic, false),
    publishPreview: setStarting,
  }
}
