import idea from "@twemoji/svg/1f4a1.svg";
import like from "@twemoji/svg/1f44d.svg";
import clap from "@twemoji/svg/1f44f.svg";
import fire from "@twemoji/svg/1f525.svg";
import laugh from "@twemoji/svg/1f602.svg";
import {
  DataPacket_Kind,
  type Room,
  RoomEvent,
  type RoomEventCallbacks,
} from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";

// 配列のインデックスを 1 バイトで送る。
export const reactions = [
  { emoji: "👏", label: "拍手", src: clap },
  { emoji: "👍", label: "いいね", src: like },
  { emoji: "🔥", label: "すごい", src: fire },
  { emoji: "💡", label: "なるほど", src: idea },
  { emoji: "😂", label: "おもしろい", src: laugh },
];

const topic = "lume.reaction";
type Burst = {
  target: string | null;
  id: number;
  emoji: string;
  src: string;
  x: number;
};

export function useReactions(
  room: Room,
  target: string | null,
  enabled: boolean,
) {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const next = useRef(0);
  const show = useCallback(
    (index: number) => {
      const reaction = reactions[index];
      if (!reaction) return;
      const burst = {
        target,
        id: next.current++,
        emoji: reaction.emoji,
        src: reaction.src,
        x: 8 + Math.random() * 80,
      };
      setBursts((items) => [...items.slice(-39), burst]);
    },
    [target],
  );
  useEffect(() => {
    setBursts([]);
    if (!enabled) return;
    const receive: RoomEventCallbacks["dataReceived"] = (
      bytes,
      sender,
      kind,
      channel,
    ) => {
      if (
        sender &&
        channel === topic &&
        kind === DataPacket_Kind.LOSSY &&
        bytes.length === 1
      ) {
        show(bytes[0]);
      }
    };
    room.on(RoomEvent.DataReceived, receive);
    return () => {
      room.off(RoomEvent.DataReceived, receive);
    };
  }, [room, show, enabled]);
  return {
    bursts: bursts.filter((burst) => burst.target === target),
    remove: (id: number) =>
      setBursts((items) => items.filter((item) => item.id !== id)),
    send(index: number) {
      show(index);
      void room.localParticipant
        .publishData(Uint8Array.of(index), { reliable: false, topic })
        .catch(() => {
          /* 再接続中の拍手は再送しない */
        });
    },
  };
}
