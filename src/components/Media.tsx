import type { Track } from "livekit-client";
import { useEffect, useRef } from "react";
import type { useReactions } from "../hooks/useReactions";

export function Video({ track, controls = true }: { track: Track; controls?: boolean }) {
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

export function ReactionBursts({ reaction }: { reaction: ReturnType<typeof useReactions> }) {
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
