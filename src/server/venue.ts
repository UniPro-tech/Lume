import { and, eq, getTableColumns, max } from "drizzle-orm"
import { type Command, DEFAULT_EVENT_NAME, isPending } from "../model"
import { db } from "./db"
import { media } from "./livekit"
import { comments, talks, user, venue } from "./schema"

export class VenueError extends Error {}
function requireCondition(ok: unknown, message = "この操作を行う権限がありません"): asserts ok {
  if (!ok) throw new VenueError(message)
}

const profile = { id: user.id, name: user.name, isHost: user.isHost }
const changed = "大会の状態が変わりました。最新の表示を確認してください"
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function member(tx: Transaction, userId: string) {
  const [actor] = await tx.select(profile).from(user).where(eq(user.id, userId))
  requireCondition(actor, "ログインし直してください")
  return actor
}

export function readVenue(userId: string) {
  return db.transaction(
    async (tx) => {
      const [state] = await tx.select().from(venue)
      const me = await member(tx, userId)
      const list = await tx
        .select({ ...getTableColumns(talks), speaker: user.name })
        .from(talks)
        .innerJoin(user, eq(user.id, talks.userId))
        .orderBy(talks.position)
      return { ...state, me, talks: list }
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

export function readComments(eventId: string) {
  return db
    .select({ ...getTableColumns(comments) })
    .from(comments)
    .innerJoin(venue, and(eq(venue.eventId, eventId), eq(venue.live, true)))
    .orderBy(comments.id)
}

// 会場は常に1件。更新とトークン発行を直列化し、別の開催回への古い操作を拒否する。
async function lockVenue(tx: Transaction, expected?: string) {
  const [state] = await tx.select().from(venue).for("update")
  requireCondition(state && (!expected || state.eventId === expected), changed)
  return state
}

export function join(userId: string, eventId: string, viewOnly = false) {
  return db.transaction(async (tx) => {
    const state = await lockVenue(tx, eventId)
    requireCondition(state.live, "開催前は入室できません")
    const actor = await member(tx, userId)
    // 同一アカウントの登壇用タブと衝突させず、権限更新の対象からも外す。
    if (viewOnly) {
      return media.ticket(eventId, {
        id: `view:${crypto.randomUUID()}`,
        name: actor.name,
        viewOnly: true,
      })
    }
    return media.ticket(eventId, actor)
  })
}

async function syncPermissions(tx: Transaction, eventId: string, userId: string, optional = false) {
  const actor = await member(tx, userId)
  const [active] = await tx.select().from(talks).where(eq(talks.status, "presenting"))
  await media.update(eventId, actor.id, actor.isHost, active?.userId === actor.id, optional)
}

// CLI 専用。接続中の参加者にも変更を適用する。
export function setHost(userId: string, isHost: boolean) {
  return db.transaction(async (tx) => {
    const state = await lockVenue(tx)
    const actor = await member(tx, userId)
    await tx.update(user).set({ isHost }).where(eq(user.id, userId))
    if (state.live) await syncPermissions(tx, state.eventId, userId, true)
    return actor.name
  })
}

export function execute(userId: string, { eventId, operation: op }: Command) {
  return db.transaction(async (tx) => {
    const state = await lockVenue(tx, eventId)
    const actor = await member(tx, userId)
    const host = actor.isHost
    switch (op.type) {
      case "rename":
        requireCondition(host)
        await tx.update(venue).set({ eventName: op.name })
        return
      case "open":
        requireCondition(host)
        requireCondition(!state.live, changed)
        await media.open(eventId)
        await tx.update(venue).set({ live: true })
        return
      case "close":
        requireCondition(host)
        requireCondition(state.live, changed)
        await media.close(eventId)
        await tx.delete(comments)
        await tx.delete(talks)
        await tx.update(venue).set({
          live: false,
          eventId: crypto.randomUUID(),
          eventName: DEFAULT_EVENT_NAME,
          lastTalkId: null,
        })
        return
      case "sync":
        requireCondition(state.live, changed)
        await syncPermissions(tx, eventId, userId)
        return
      case "comment":
        requireCondition(state.live, changed)
        await tx.insert(comments).values({
          userId,
          author: actor.name,
          isHost: host,
          body: op.body,
        })
        return
      case "register": {
        const [last] = await tx.select({ position: max(talks.position) }).from(talks)
        await tx.insert(talks).values({ ...op.fields, userId, position: (last.position ?? 0) + 1 })
        return
      }
    }

    const list = await tx.select().from(talks).orderBy(talks.position)
    const talk = list.find((item) => item.id === op.id)
    requireCondition(talk, changed)
    const mine = talk.userId === userId
    const target = eq(talks.id, talk.id)
    const pending = isPending(talk.status)

    switch (op.type) {
      case "edit":
        requireCondition(mine && pending)
        await tx.update(talks).set(op.fields).where(target)
        return
      case "cancel":
        requireCondition((mine || host) && pending)
        await tx.delete(talks).where(target)
        return
      case "move": {
        requireCondition(host && pending)
        const queue = list.filter((item) => isPending(item.status))
        const other = queue[queue.indexOf(talk) + (op.direction === "up" ? -1 : 1)]
        requireCondition(other, changed)
        await tx.update(talks).set({ position: other.position }).where(target)
        await tx.update(talks).set({ position: talk.position }).where(eq(talks.id, other.id))
        return
      }
      case "call":
        requireCondition(host && state.live && pending)
        requireCondition(
          !list.some((item) => item.status === "presenting"),
          "発表中は指名できません",
        )
        await tx.update(talks).set({ status: "waiting" }).where(eq(talks.status, "called"))
        await tx.update(talks).set({ status: "called" }).where(target)
        return
      case "uncall":
        requireCondition(host && state.live && talk.status === "called")
        await tx.update(talks).set({ status: "waiting" }).where(target)
        return
      case "start":
        requireCondition(state.live && mine && talk.status === "called")
        await tx.update(talks).set({ status: "presenting" }).where(target)
        await tx.update(venue).set({ lastTalkId: talk.id })
        await media.update(eventId, userId, host, true)
        return
      case "finish": {
        requireCondition(state.live && (mine || host) && talk.status === "presenting")
        const speaker = await member(tx, talk.userId)
        await tx.update(talks).set({ status: "done" }).where(target)
        await media.update(eventId, speaker.id, speaker.isHost, false, true)
        return
      }
    }
  })
}
