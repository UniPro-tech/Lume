import { createFileRoute, Navigate } from "@tanstack/react-router";
import { z } from "zod";
import { Loading, Login } from "../components/Account";
import { useVenue } from "../hooks/useVenue";

// ログイン後はアプリ内の既知の画面だけに戻す。
export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    next: z.literal("/live").optional().catch(undefined),
  }),
  component: LoginPage,
});

function LoginPage() {
  const query = useVenue();
  const { next = "/venue" } = Route.useSearch();
  if (!query.data) return <Loading query={query} />;
  if (query.data.state) return <Navigate to={next} replace />;
  return <Login configured={query.data.configured} callbackURL={next} />;
}
