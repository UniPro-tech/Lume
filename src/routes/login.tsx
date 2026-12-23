import { createFileRoute, Navigate } from "@tanstack/react-router"
import { z } from "zod"
import { Loading, Login } from "../components/Account"
import { useVenue } from "../hooks/useVenue"

// ログイン後はアプリ内の既知の画面だけに戻す。
export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    next: z.enum(["/live", "/register", "/view"]).optional().catch(undefined),
    edit: z.uuid().optional().catch(undefined),
  }),
  component: LoginPage,
})

function LoginPage() {
  const query = useVenue()
  const { next = "/venue", edit } = Route.useSearch()
  if (!query.data) return <Loading query={query} />
  const talkId = next === "/register" ? edit : undefined
  if (query.data.state) return <Navigate to={next} search={{ edit: talkId }} replace />
  return (
    <Login
      configured={query.data.configured}
      callbackURL={talkId ? `/register?edit=${talkId}` : next}
    />
  )
}
