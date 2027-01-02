import { createFileRoute, Navigate } from "@tanstack/react-router";
import { z } from "zod";
import { useSsoConfigured } from "@/hooks/useAuth";
import { Loading, Login } from "../components/Account";
import { useEvent } from "../hooks/useVenue";

// ログイン後はアプリ内の既知の画面だけに戻す。
export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    next: z.enum(["/live", "/calendar"]).optional().catch(undefined),
    event: z.uuid().optional().catch(undefined),
  }),
  component: LoginPage,
});

function LoginPage() {
  const query = useEvent();
  const ssoQuery = useSsoConfigured();
  const { next, event } = Route.useSearch();
  if (!query.data || !ssoQuery.data) return <Loading query={query} />;
  if (query.data) {
    if (next) return <Navigate to={next} replace />;
    return <Navigate to="/venue" search={{ event }} replace />;
  }
  return (
    <Login configured={ssoQuery.data.configured} next={next} event={event} />
  );
}
