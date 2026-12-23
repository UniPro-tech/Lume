import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// NodeCG のグラフィックと必要なランタイムだけをアプリと同じポートで配信する。
const nodecg = {
  target: process.env.NODECG_URL || "http://127.0.0.1:9090",
  changeOrigin: true,
  headers: { cookie: "", authorization: "" },
}

export default defineConfig({
  plugins: [tailwindcss(), tanstackStart(), react()],
  server: {
    watch: { usePolling: true, interval: 400 },
    proxy: {
      "^/bundles/lume/graphics/(index\\.html|overlay\\.(js|css))($|\\?)": nodecg,
      "^/(api|socket|client_registration)\\.js($|\\?)": nodecg,
      "/socket.io/": { ...nodecg, ws: true },
    },
  },
})
