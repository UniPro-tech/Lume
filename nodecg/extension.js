// 公開画面には NodeCG の管理用 Socket.IO を中継せず、稼働状態だけを返す。
export default function extension(nodecg) {
  const router = nodecg.Router()
  router.get("/status", (_request, response) => {
    response.set("Cache-Control", "no-store").json({ status: "ok" })
  })
  nodecg.mount("/lume", router)
}
