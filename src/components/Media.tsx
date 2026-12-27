import type { Track } from "livekit-client";
import { Mic } from "lucide-react";
import { useEffect, useRef } from "react";
import type { useReactions } from "../hooks/useReactions";

export function HostAnnouncement({ name }: { name?: string | null }) {
  return (
    <div
      role="status"
      className="grid max-w-[80%] justify-items-center gap-2 text-center sm:gap-4"
    >
      <div className="grid size-12 place-items-center rounded-full bg-gold/15 text-gold sm:size-20">
        <Mic className="size-6 sm:size-10" />
      </div>
      <strong className="text-[clamp(1.1rem,2vw,2.5rem)]">
        司会からのアナウンス
      </strong>
      <span className="flex max-w-full items-center gap-2 text-sm text-white/80 sm:text-base">
        <span className="size-2 shrink-0 rounded-full bg-gold" />
        {name && <span className="truncate">{name}</span>}
        <span className="shrink-0">音声配信中</span>
      </span>
    </div>
  );
}

export function Video({
  track,
  controls = true,
}: {
  track: Track;
  controls?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  return (
    <video
      className="absolute inset-0 size-full object-contain"
      aria-label="共有画面"
      autoPlay
      playsInline
      muted
      controls={controls}
      ref={ref}
    />
  );
}

export function Audio({ track }: { track: Track }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  // biome-ignore lint/a11y/useMediaCaption: ライブのマイク音声には字幕トラックがない
  return <audio className="hidden" ref={ref} autoPlay />;
}

export function ReactionBursts({
  reaction,
}: {
  reaction: ReturnType<typeof useReactions>;
}) {
  return reaction.bursts.map(({ id, x, emoji, src }) => (
    <img
      key={id}
      data-testid="reaction-burst"
      src={src}
      alt={emoji}
      draggable={false}
      className="pointer-events-none absolute bottom-[4%] size-[2.15rem] animate-rise"
      style={{ left: `${x}%` }}
      onAnimationEnd={() => reaction.remove(id)}
    />
  ));
}
