import { serve } from "srvx/node";
import { staticMiddleware } from "srvx/static";
import app from "../dist/server/server.js";

serve({
	hostname: "0.0.0.0",
	port: process.env.PORT || 5173,
	middleware: [staticMiddleware({ dir: "dist/client" })],
	fetch: app.fetch,
});
