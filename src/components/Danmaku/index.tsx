import { useEffect, useRef } from "react";
import type { getDanmaku } from "@/api";
import { useDanmaku } from "@/hooks/useVenue";
import { DanmakuRenderer } from "./renderer";

export function Danmaku({ eventId }: { eventId: string }) {
  const { data } = useDanmaku(eventId);

  return data ? <Overlay data={data} /> : null;
}

type Lines = NonNullable<Awaited<ReturnType<typeof getDanmaku>>>;

function Overlay({ data }: { data: Lines }) {
  const layer = useRef<HTMLDivElement>(null);
  const renderer = useRef<DanmakuRenderer | null>(null);

  // 描画エンジンの生成・破棄
  useEffect(() => {
    const element = layer.current;
    if (!element) return;

    const instance = new DanmakuRenderer(element);
    renderer.current = instance;

    return () => {
      instance.destroy();
      if (renderer.current === instance) {
        renderer.current = null;
      }
    };
  }, []);

  // 初回の履歴は除外し、新着だけを描画する
  const lastId = useRef(data.at(-1)?.id ?? 0);

  useEffect(() => {
    const newest = data.at(-1)?.id;
    const instance = renderer.current;

    if (!instance || !newest || newest <= lastId.current) return;

    const comments = data
      .filter(({ id }) => id > lastId.current)
      .map(({ body }) => ({ body }));

    // 描画対象を先に確定し、重複投入を防ぐ
    lastId.current = newest;

    void instance.render(comments);
  }, [data]);

  return <div ref={layer} className="danmaku-layer" aria-hidden="true" />;
}
