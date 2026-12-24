// 公開画面には NodeCG の管理用 Socket.IO を中継せず、表示設定だけを返す。
export default function extension(nodecg) {
  const visible = nodecg.Replicant("showComments", { defaultValue: true })
  const router = nodecg.Router()
  router.get("/show-comments", (_request, response) => {
    response.set("Cache-Control", "no-store").json(visible.value === true)
  })
  nodecg.mount("/lume", router)
}
