import { createFileRoute, Navigate } from "@tanstack/react-router"
import { z } from "zod"
import { Loading, Login } from "../components/Account"
import { useVenue } from "../hooks/useVenue"

// ログイン後はアプリ内の既知の画面だけに戻す。
export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    next: z.enum(["/live", "/calendar"]).optional().catch(undefined),
    event: z.uuid().optional().catch(undefined),
  }),
  component: LoginPage,
})

function LoginPage() {
  const query = useVenue()
  const { next = "/venue", event } = Route.useSearch()
  if (!query.data) return <Loading query={query} />
  if (event && next === "/venue") {
    if (query.data.state) return <Navigate to="/venue" search={{ event }} replace />
    return <Login configured={query.data.configured} callbackURL={`/venue?event=${event}`} />
  }
  if (query.data.state) return <Navigate to={next} replace />
  return <Login configured={query.data.configured} callbackURL={next} />
}
