const layer = document.getElementById("comments")
const lanes = []

function scrollComment(comment) {
  const screen = window.innerWidth
  if (!screen || !window.innerHeight) return
  const line = document.createElement("span")
  line.textContent = comment.body
  layer.append(line)

  // 通常は4秒で通過。長文は速くなりすぎないように速度を制限する。
  const width = line.offsetWidth
  const distance = screen + width
  const duration = Math.max(4000, (distance / screen) * 2000)
  const speed = distance / duration
  const height = line.offsetHeight
  if (!height) {
    line.remove()
    return
  }
  const top = window.innerHeight * 0.14 // 大会名の下から流す
  const count = Math.max(1, Math.floor((window.innerHeight - top) / height))
  const now = performance.now()
  let lane = 0
  let start = Infinity
  // 右端で前の末尾が入り、左端でも追いつかない行を上から探す。
  for (let i = 0; i < count; i++) {
    const prev = lanes[i]
    const available = prev ? Math.max(now, prev.entered, prev.exited - screen / speed) : now
    if (available < start) {
      start = available
      lane = i
    }
    if (start === now) break
  }
  const delay = start - now
  if (delay > 5000) {
    line.remove()
    return
  }
  const gap = height / 2
  lanes[lane] = { entered: start + (width + gap) / speed, exited: start + (distance + gap) / speed }
  line.style.top = `${top + lane * height}px`
  const motion = line.animate(
    [{ transform: "translateX(0)" }, { transform: `translateX(-${distance}px)` }],
    { delay, duration },
  )
  motion.onfinish = () => line.remove()
}

window.addEventListener("message", async (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== window.parent ||
    window === window.parent
  )
    return
  if (event.data?.type !== "lume:comments" || !Array.isArray(event.data.comments)) return
  // フォントが切り替わっても列が重ならないよう、幅の計測前に必要な文字を読み込む。
  const text = event.data.comments.map((comment) => comment.body).join("")
  await document.fonts.load('800 1em "Noto Sans JP Variable"', text).catch(() => [])
  for (const comment of event.data.comments) scrollComment(comment)
})
