import { createFileRoute } from "@tanstack/react-router";
import { auth } from "../../../server/auth";

// セッション確認はサーバー内で行う。プロフィール変更や OAuth トークン取得は公開しない。
const publicPaths = new Set([
  "/api/auth/sign-in/social",
  "/api/auth/callback/unique",
  "/api/auth/sign-out",
  "/api/auth/error",
]);

function handle({ request }: { request: Request }) {
  if (!publicPaths.has(new URL(request.url).pathname))
    return new Response(null, { status: 404 });
  return auth.handler(request);
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: { GET: handle, POST: handle },
  },
});
