import { useQueryClient } from "@tanstack/react-query";
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { getTicket, getViewTicket, runCommand } from "../api";
import { HOST_ATTRIBUTE } from "../model";

export function useRoom(eventId: string, { viewOnly = false } = {}) {
  const [room] = useState(() => new Room());
  const [joining, setJoining] = useState(viewOnly);
  const [error, setError] = useState("");
  const connection = useRef<AbortController | null>(null);
  const client = useQueryClient();
  const [, refresh] = useReducer((n) => n + 1, 0);

  const sync = useCallback(async () => {
    const signal = connection.current?.signal;
    if (!signal || signal.aborted) return;
    if (viewOnly) {
      await client.invalidateQueries({ queryKey: ["view"] });
      return;
    }
    try {
      const result = await runCommand({
        data: { eventId, operation: { type: "sync" } },
        signal,
      });
      if (signal.aborted) return;
      if (result.error) throw new Error(result.error);
      setError("");
    } catch {
      if (signal.aborted) return;
      setError("配信権限を取得できませんでした。再入室してください。");
      await room.disconnect();
    }
    if (!signal.aborted) {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["venue"] }),
        client.invalidateQueries({ queryKey: ["comments", eventId] }),
      ]);
    }
  }, [client, room, eventId, viewOnly]);

  useEffect(() => {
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
      RoomEvent.ParticipantAttributesChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
    ] as const;
    for (const event of events) room.on(event, refresh);
    room.on(RoomEvent.Reconnected, sync);
    return () => {
      connection.current?.abort();
      for (const event of events) room.off(event, refresh);
      room.off(RoomEvent.Reconnected, sync);
      void room.disconnect();
    };
  }, [room, sync]);

  const connect = useCallback(async () => {
    // 以前の入室処理の失敗で、再入室後の接続を切断しない。
    connection.current?.abort();
    connection.current = new AbortController();
    const { signal } = connection.current;
    setJoining(true);
    setError("");
    try {
      const issueTicket = viewOnly ? getViewTicket : getTicket;
      const { token, url } = await issueTicket({ data: { eventId }, signal });
      if (signal.aborted) return;
      await room.connect(url, token);
      if (!signal.aborted) await sync();
    } catch {
      if (signal.aborted) return;
      setError(
        "配信に接続できません。イベントの状態とLiveKitの接続先をご確認ください。",
      );
      await room.disconnect();
    } finally {
      if (!signal.aborted) setJoining(false);
    }
  }, [eventId, room, sync, viewOnly]);

  useEffect(() => {
    if (viewOnly) void connect();
  }, [viewOnly, connect]);

  const connected = room.state === ConnectionState.Connected;
  const reconnecting =
    room.state === ConnectionState.Reconnecting ||
    room.state === ConnectionState.SignalReconnecting;
  const participants = Array.from(room.remoteParticipants.values());
  const tracks = participants.flatMap((participant) =>
    Array.from(participant.trackPublications.values()).flatMap((pub) =>
      pub.track && !pub.isMuted ? [pub.track] : [],
    ),
  );
  return {
    room,
    connected,
    reconnecting,
    connect,
    joining,
    error,
    hostMicOn: participants.some((participant) => {
      const mic = participant.getTrackPublication(Track.Source.Microphone);
      return (
        mic?.track &&
        !mic.isMuted &&
        participant.attributes[HOST_ATTRIBUTE] === "true"
      );
    }),
    audio: tracks.filter((t) => t.source === Track.Source.Microphone),
    screen: tracks.find((t) => t.source === Track.Source.ScreenShare),
  };
}
