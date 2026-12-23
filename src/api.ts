import { createServerFn } from "@tanstack/react-start"
import { getRequestHeaders, setResponseHeader } from "@tanstack/react-start/server"
import { commandInput, eventInput, ticketInput } from "./model"
import { auth, configured } from "./server/auth"
import { execute, join, readComments, readVenue, VenueError } from "./server/venue"

async function currentUser() {
  setResponseHeader("Cache-Control", "private, no-store")
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  return session?.user.id
}

async function requireUser() {
  const id = await currentUser()
  if (!id) throw new VenueError("ログインし直してください")
  return id
}

export const getVenue = createServerFn({ method: "GET" }).handler(async () => {
  const id = await currentUser()
  return { configured, state: id ? await readVenue(id) : null }
})

export const getComments = createServerFn({ method: "GET" })
  .validator(eventInput)
  .handler(async ({ data }) => {
    await requireUser()
    return readComments(data.eventId)
  })

export const runCommand = createServerFn({ method: "POST" })
  .validator(commandInput)
  .handler(async ({ data }) => {
    try {
      await execute(await requireUser(), data)
      return { error: null }
    } catch (error) {
      if (error instanceof VenueError) return { error: error.message }
      console.error("大会の更新に失敗しました", error)
      return { error: "操作に失敗しました。接続状態を確認してもう一度お試しください" }
    }
  })

export const getTicket = createServerFn({ method: "POST" })
  .validator(ticketInput)
  .handler(async ({ data }) => join(await requireUser(), data.eventId, data.viewOnly))

export type Venue = NonNullable<Awaited<ReturnType<typeof getVenue>>["state"]>
export type Talk = Venue["talks"][number]
