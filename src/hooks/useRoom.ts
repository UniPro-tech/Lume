import { useQueryClient } from "@tanstack/react-query"
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client"
import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import { getTicket, runCommand } from "../api"

export function useRoom(eventId: string, { viewOnly = false } = {}) {
  const [room] = useState(() => new Room())
  const [joining, setJoining] = useState(viewOnly)
  const [error, setError] = useState("")
  const alive = useRef(false)
  const client = useQueryClient()
  const [, refresh] = useReducer((n) => n + 1, 0)

  const sync = useCallback(async () => {
    try {
      if (!viewOnly) {
        const result = await runCommand({ data: { eventId, operation: { type: "sync" } } })
        if (result.error) throw new Error(result.error)
      }
      setError("")
    } catch {
      setError("配信権限を取得できませんでした。再入室してください。")
      await room.disconnect()
    } finally {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["venue"] }),
        client.invalidateQueries({ queryKey: ["comments", eventId] }),
      ])
    }
  }, [client, room, eventId, viewOnly])

  useEffect(() => {
    alive.current = true
    const events = [
      RoomEvent.ConnectionStateChanged,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.AudioPlaybackStatusChanged,
      RoomEvent.ParticipantPermissionsChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
    ] as const
    for (const event of events) room.on(event, refresh)
    room.on(RoomEvent.Reconnected, sync)
    return () => {
      alive.current = false
      for (const event of events) room.off(event, refresh)
      room.off(RoomEvent.Reconnected, sync)
      void room.disconnect()
    }
  }, [room, sync])

  const connect = useCallback(async () => {
    setJoining(true)
    setError("")
    try {
      const { token, url } = await getTicket({ data: { eventId, viewOnly } })
      if (!alive.current) return
      await room.connect(url, token)
      if (!alive.current) return await room.disconnect()
      await sync()
    } catch {
      await room.disconnect()
      setError("配信に接続できません。大会の状態とLiveKitの接続先をご確認ください。")
    } finally {
      setJoining(false)
    }
  }, [eventId, room, sync, viewOnly])

  useEffect(() => {
    if (viewOnly) void connect()
  }, [viewOnly, connect])

  const connected = room.state === ConnectionState.Connected
  const reconnecting =
    room.state === ConnectionState.Reconnecting || room.state === ConnectionState.SignalReconnecting
  const tracks = Array.from(room.remoteParticipants.values()).flatMap((participant) =>
    Array.from(participant.trackPublications.values()).flatMap((pub) =>
      pub.track && !pub.isMuted ? [pub.track] : [],
    ),
  )
  return {
    room,
    connected,
    reconnecting,
    connect,
    joining,
    error,
    audio: tracks.filter((t) => t.source === Track.Source.Microphone),
    screen: tracks.find((t) => t.source === Track.Source.ScreenShare),
  }
}
