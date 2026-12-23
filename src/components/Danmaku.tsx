import { useEffect, useRef, useState } from "react"
import { useComments } from "../hooks/useVenue"

export function Danmaku({ eventId }: { eventId: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const { data } = useComments(eventId)
  const lastId = useRef<number | undefined>(undefined)

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin === location.origin &&
        event.source === frame.current?.contentWindow &&
        event.data === "lume:ready"
      ) {
        setReady(true)
      }
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [])

  useEffect(() => {
    if (!data) return
    const previous = lastId.current
    lastId.current = data.at(-1)?.id ?? 0
    // 初回取得した履歴は流さず、本文と司会フラグだけを同じタブのグラフィックへ渡す。
    if (previous === undefined || !ready || lastId.current <= previous) return
    const comments = data
      .filter(({ id }) => id > previous)
      .map(({ body, isHost }) => ({ body, isHost }))
    frame.current?.contentWindow?.postMessage({ type: "lume:comments", comments }, location.origin)
  }, [data, ready])

  return (
    <iframe
      ref={frame}
      title="弾幕"
      src="/bundles/lume/graphics/index.html"
      tabIndex={-1}
      className="pointer-events-none absolute inset-0 size-full"
      style={{ visibility: ready ? "visible" : "hidden" }}
    />
  )
}
