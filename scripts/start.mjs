import { serve } from "srvx/node";
import { staticMiddleware } from "srvx/static";

for (const key of [
  "BETTER_AUTH_SECRET",
  "DATABASE_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
]) {
  if (!process.env[key]) throw new Error(`${key} is required`);
}

const { default: app } = await import("../dist/server/server.js");

serve({
  hostname: "0.0.0.0",
  port: process.env.PORT || 5173,
  middleware: [staticMiddleware({ dir: "dist/client" })],
  fetch: app.fetch,
});
