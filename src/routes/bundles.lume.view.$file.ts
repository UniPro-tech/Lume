import { createFileRoute } from "@tanstack/react-router"
import { getGraphic } from "../server/nodecg"

export const Route = createFileRoute("/bundles/lume/view/$file")({
  server: {
    handlers: { GET: ({ params }) => getGraphic(params.file) },
  },
})
