import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { commentsEnabled, getGraphic } from "../src/server/nodecg"

describe("NodeCG との連携", () => {
  const request = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubEnv("NODECG_URL", "http://nodecg.test:9090")
    vi.stubGlobal("fetch", request)
  })

  afterEach(() => {
    request.mockReset()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("表示設定が明示的に true のときだけコメントを公開する", async () => {
    request.mockResolvedValueOnce(Response.json(true))
    expect(await commentsEnabled()).toBe(true)
    expect(request).toHaveBeenCalledWith(new URL("http://nodecg.test:9090/lume/show-comments"), {
      redirect: "error",
      signal: expect.any(AbortSignal),
    })
    for (const response of [
      Response.json(false),
      Response.json("true"),
      Response.json(true, { status: 503 }),
      new Response("invalid"),
    ]) {
      request.mockResolvedValueOnce(response)
      expect(await commentsEnabled()).toBe(false)
    }
    request.mockRejectedValueOnce(new Error("offline"))
    expect(await commentsEnabled()).toBe(false)
  })

  it("許可したグラフィックだけを取得して、本文とアプリ側で設定したヘッダーだけを返す", async () => {
    expect((await getGraphic("dashboard.html")).status).toBe(404)
    expect(request).not.toHaveBeenCalled()
    request.mockResolvedValueOnce(new Response("css", { headers: { "Set-Cookie": "test=1" } }))
    const file = await getGraphic("overlay.css")
    expect(request).toHaveBeenCalledWith(
      new URL("http://nodecg.test:9090/bundles/lume/view/overlay.css"),
      { redirect: "error", signal: expect.any(AbortSignal) },
    )
    expect(file.headers.has("Set-Cookie")).toBe(false)
    expect(file.headers.get("Content-Type")).toContain("text/css")
    expect(await file.text()).toBe("css")
  })

  it("接続失敗時やエラー応答時には NodeCG の内部情報を返さない", async () => {
    request.mockRejectedValueOnce(new Error("offline"))
    request.mockResolvedValueOnce(new Response("internal error", { status: 500 }))
    for (const asset of ["overlay.js", "index.html"]) {
      const response = await getGraphic(asset)
      expect(response.status).toBe(502)
      expect(await response.text()).toBe("")
    }
  })
})
