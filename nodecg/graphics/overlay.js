// コメントはログイン済みの親画面からのみ受け取る。Replicant には表示設定だけを保存する。
const visible = window.nodecg.Replicant("showComments", { defaultValue: true })
const layer = document.getElementById("comments")
const lanes = Array(8).fill(0)
let cursor = 0

visible.on("change", (enabled) => {
  window.parent.postMessage("lume:ready", location.origin)
  if (enabled === true) return
  layer.replaceChildren()
  lanes.fill(0)
})

function scrollComment(comment) {
  const now = performance.now()
  // 同じ行では前のコメントの末尾を待ち、全行を一定速度で流す。
  let lane = cursor
  for (let i = 1; i < lanes.length; i++) {
    const index = (cursor + i) % lanes.length
    if (lanes[index] < lanes[lane]) lane = index
  }
  cursor = (lane + 1) % lanes.length
  const delay = Math.max(0, lanes[lane] - now)
  if (delay > 5000) return

  const line = document.createElement("span")
  line.textContent = comment.body
  if (comment.isHost) line.className = "host"
  line.style.top = `${14 + lane * 10}%`
  layer.append(line)

  const speed = Math.max(120, window.innerWidth / 6) / 1000
  const width = line.offsetWidth
  lanes[lane] = now + delay + (width + 32) / speed
  const distance = window.innerWidth + width
  const motion = line.animate(
    [{ transform: "translateX(0)" }, { transform: `translateX(-${distance}px)` }],
    { delay, duration: distance / speed },
  )
  motion.onfinish = () => line.remove()
}

window.addEventListener("message", (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== window.parent ||
    window === window.parent
  )
    return
  if (visible.value !== true || event.data?.type !== "lume:comments") return
  for (const comment of event.data.comments) scrollComment(comment)
})
