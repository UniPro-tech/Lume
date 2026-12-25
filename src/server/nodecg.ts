const graphics = new Map([
  ["index.html", "text/html"],
  ["overlay.css", "text/css"],
  ["overlay.js", "text/javascript"],
])

function request(path: string) {
  const url = new URL(path, process.env.NODECG_URL || "http://127.0.0.1:9090")
  return fetch(url, { redirect: "error", signal: AbortSignal.timeout(1000) })
}

// NodeCG の稼働状態を確認できない場合も公開用 API には本文を返さない。
export async function nodecgAvailable() {
  try {
    const response = await request("/lume/status")
    const status: unknown = await response.json()
    return (
      response.ok &&
      typeof status === "object" &&
      status !== null &&
      "status" in status &&
      status.status === "ok"
    )
  } catch {
    return false
  }
}

// 静的マウントの3ファイルだけを中継し、Cookie や認証ヘッダーは双方向とも転送しない。
export async function getGraphic(file: string) {
  const type = graphics.get(file)
  if (!type) return new Response(null, { status: 404 })
  try {
    const response = await request(`/bundles/lume/view/${file}`)
    if (!response.ok) return new Response(null, { status: 502 })
    return new Response(await response.text(), {
      headers: {
        "Content-Type": `${type}; charset=utf-8`,
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self' data:; frame-ancestors 'self'; base-uri 'none'",
      },
    })
  } catch {
    return new Response(null, { status: 502 })
  }
}
