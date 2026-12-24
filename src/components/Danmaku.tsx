import fontStyles from "@fontsource-variable/noto-sans-jp/index.css?url"
import { useEffect, useRef, useState } from "react"
import type { getDanmaku } from "../api"
import { useDanmaku } from "../hooks/useVenue"

export function Danmaku({ eventId }: { eventId: string }) {
  const { data } = useDanmaku(eventId)
  return data ? <Overlay data={data} /> : null
}

type Lines = NonNullable<Awaited<ReturnType<typeof getDanmaku>>>

function Overlay({ data }: { data: Lines }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  // 初回の履歴だけを除外し、iframe の準備中に届いた新着は残す。
  const lastId = useRef(data.at(-1)?.id ?? 0)

  function loadFonts() {
    // iframe は親の @font-face を継承しないため、同梱の日本語フォントを読み込む。
    const doc = frame.current?.contentDocument
    if (!doc?.getElementById("comments")) return
    const fonts = doc.createElement("link")
    fonts.rel = "stylesheet"
    fonts.href = fontStyles
    fonts.onload = fonts.onerror = () => setReady(true)
    doc.head.append(fonts)
  }

  useEffect(() => {
    const target = frame.current?.contentWindow
    const newest = data.at(-1)?.id
    if (!ready || !target || !newest || newest <= lastId.current) return
    const comments = data.filter(({ id }) => id > lastId.current).map(({ body }) => ({ body }))
    target.postMessage({ type: "lume:comments", comments }, location.origin)
    lastId.current = newest
  }, [data, ready])

  return (
    <iframe
      ref={frame}
      title="弾幕"
      src="/bundles/lume/view/index.html"
      onLoad={loadFonts}
      tabIndex={-1}
      className="pointer-events-none absolute inset-0 size-full"
      style={{ visibility: ready ? "visible" : "hidden" }}
    />
  )
}
