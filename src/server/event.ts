import { and, desc, eq, gt, gte, isNull, max, or, sql } from "drizzle-orm";
import { type Command, isPending } from "../model";
import { db } from "./db";
import { media } from "./livekit";
import { comments, talks, user, venue } from "./schema";

export class VenueError extends Error {}
export function requireCondition(
  ok: unknown,
  message = "この操作を行う権限がありません",
): asserts ok {
  if (!ok) throw new VenueError(message);
}

const changed = "イベントの状態が変わりました。最新の表示を確認してください";
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function member(tx: Transaction, userId: string, hostId: string | null) {
  const [actor] = await tx
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(eq(user.id, userId));
  requireCondition(actor, "ログインし直してください");
  return { ...actor, isHost: hostId === actor.id };
}

export const currentOrUpcoming = or(
  venue.live,
  and(eq(venue.closed, false), gt(venue.endsAt, sql`now()`)),
);
// イベントがないときだけ、表示用に旧会場の行を使う。
const available = or(currentOrUpcoming, isNull(venue.hostId));
const priority = [desc(venue.live), venue.startsAt];

export async function readEvent(userId: string, eventId?: string) {
  const data = await db.transaction(
    async (tx) => {
      const [event] = await tx
        .select({ state: venue, hostName: user.name })
        .from(venue)
        .leftJoin(user, eq(user.id, venue.hostId))
        .where(
          eventId
            ? and(currentOrUpcoming, eq(venue.eventId, eventId))
            : available,
        )
        .orderBy(...priority)
        .limit(1);
      if (!event) return null;
      const { hostId, startsAt, endsAt, ...state } = event.state;
      const me = await member(tx, userId, hostId);
      if (!startsAt || !endsAt)
        return { ...state, schedule: null, me, talks: [] };
      const list = await tx
        .select({
          id: talks.id,
          title: talks.title,
          description: talks.description,
          link: talks.link,
          status: talks.status,
          speaker: user.name,
          mine: sql<boolean>`${talks.userId} = ${userId}`,
        })
        .from(talks)
        .innerJoin(user, eq(user.id, talks.userId))
        .where(eq(talks.eventId, state.eventId))
        .orderBy(talks.position);
      const schedule = {
        startsAt,
        endsAt,
        hostName: event.hostName,
        canStart: startsAt <= new Date(),
      };
      return { ...state, schedule, me, talks: list };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  return data;
}

export function readComments(eventId: string, afterId = 0) {
  return db
    .select({
      id: comments.id,
      author: comments.author,
      isHost: comments.isHost,
      body: comments.body,
      createdAt: comments.createdAt,
    })
    .from(comments)
    .innerJoin(venue, eq(venue.eventId, comments.eventId))
    .where(
      and(venue.live, eq(comments.eventId, eventId), gt(comments.id, afterId)),
    )
    .orderBy(comments.id);
}

// 公開画面には会員情報や登壇リストを返さない。
export async function readView() {
  const [state] = await db
    .select({
      eventId: venue.eventId,
      eventName: venue.eventName,
      live: venue.live,
      lastTalkId: venue.lastTalkId,
      talkTitle: talks.title,
    })
    .from(venue)
    .leftJoin(
      talks,
      and(
        eq(talks.eventId, venue.eventId),
        eq(talks.id, venue.lastTalkId),
        eq(talks.status, "presenting"),
      ),
    )
    .where(available)
    .orderBy(...priority)
    .limit(1);
  return state;
}

export function readDanmaku(eventId: string) {
  return db
    .select({ id: comments.id, body: comments.body })
    .from(comments)
    .innerJoin(venue, eq(venue.eventId, comments.eventId))
    .where(
      and(
        venue.live,
        eq(comments.eventId, eventId),
        gte(comments.createdAt, sql`now() - interval '10 seconds'`),
      ),
    )
    .orderBy(comments.id);
}

// 未開催のまま期限が過ぎたイベントも、主催者は日程を組み直せる。
export async function lockSchedule(tx: Transaction, eventId: string) {
  const [state] = await tx
    .select()
    .from(venue)
    .where(eq(venue.eventId, eventId))
    .for("update");
  requireCondition(state && state.hostId !== null && !state.closed, changed);
  return state;
}

// 会場の操作とトークン発行は、開催中・開催予定のイベントだけに許可する。
export async function lockVenue(tx: Transaction, eventId: string) {
  const state = await lockSchedule(tx, eventId);
  requireCondition(
    state.live || (state.endsAt && state.endsAt > new Date()),
    changed,
  );
  return state;
}

async function syncHostPermissions(
  tx: Transaction,
  eventId: string,
  hostId: string | null,
  optional = true,
) {
  requireCondition(hostId !== null, changed);
  const activeTalks = await tx
    .select({ userId: talks.userId, status: talks.status })
    .from(talks)
    .where(
      and(
        eq(talks.eventId, eventId),
        or(eq(talks.status, "called"), eq(talks.status, "presenting")),
      ),
    );
  const presenting = activeTalks.some(
    (talk) => talk.userId === hostId && talk.status === "presenting",
  );
  await media.update(
    eventId,
    hostId,
    true,
    presenting,
    optional,
    activeTalks.length === 0,
  );
}

// 司会の閉会と運用者の緊急閉会で、同じロックと配信停止・削除処理を使う。
export async function closeLiveEvent(
  tx: Transaction,
  state: typeof venue.$inferSelect,
) {
  requireCondition(state.live, changed);
  const { eventId } = state;
  await media.close(eventId);
  await tx.delete(comments).where(eq(comments.eventId, eventId));
  await tx.delete(talks).where(eq(talks.eventId, eventId));
  await tx
    .update(venue)
    .set({ live: false, closed: true, lastTalkId: null })
    .where(eq(venue.eventId, eventId));
}

export function join(userId: string | null, eventId: string) {
  return db.transaction(async (tx) => {
    const state = await lockVenue(tx, eventId);
    requireCondition(state.live, "開催前は入室できません");
    if (userId !== null) await member(tx, userId, state.hostId);
    return media.ticket(eventId, userId);
  });
}

async function syncPermissions(
  tx: Transaction,
  eventId: string,
  actor: Awaited<ReturnType<typeof member>>,
) {
  if (actor.isHost) {
    await syncHostPermissions(tx, eventId, actor.id, false);
    return;
  }
  const [active] = await tx
    .select({ id: talks.id })
    .from(talks)
    .where(
      and(
        eq(talks.eventId, eventId),
        eq(talks.status, "presenting"),
        eq(talks.userId, actor.id),
      ),
    );
  await media.update(eventId, actor.id, actor.isHost, Boolean(active), false);
}

export function execute(userId: string, { eventId, operation: op }: Command) {
  return db.transaction(async (tx) => {
    const state = await lockVenue(tx, eventId);
    const actor = await member(tx, userId, state.hostId);
    const host = actor.isHost;
    const current = eq(venue.eventId, eventId);
    const inEvent = eq(talks.eventId, eventId);
    switch (op.type) {
      case "rename":
        requireCondition(host);
        await tx.update(venue).set({ eventName: op.name }).where(current);
        return;
      case "open": {
        requireCondition(host);
        requireCondition(!state.live, changed);
        requireCondition(
          state.startsAt && state.startsAt <= new Date(),
          "開始日時になるまでお待ちください",
        );
        const [next] = await tx
          .select()
          .from(venue)
          .where(currentOrUpcoming)
          .orderBy(...priority)
          .limit(1);
        requireCondition(next, changed);
        requireCondition(
          !next.live,
          "別のイベントが開催中です。終了までお待ちください",
        );
        requireCondition(next.eventId === eventId, changed);
        // LiveKit を呼ぶ前に一意制約で配信枠を確保する。
        await tx.update(venue).set({ live: true }).where(current);
        await media.open(eventId);
        return;
      }
      case "close":
        requireCondition(host);
        return closeLiveEvent(tx, state);
      case "sync":
        requireCondition(state.live, changed);
        await syncPermissions(tx, eventId, actor);
        return;
      case "comment":
        requireCondition(state.live, changed);
        await tx.insert(comments).values({
          eventId,
          userId,
          author: actor.name,
          isHost: host,
          body: op.body,
        });
        return;
      case "register": {
        const [last] = await tx
          .select({ position: max(talks.position) })
          .from(talks)
          .where(inEvent);
        await tx.insert(talks).values({
          ...op.fields,
          eventId,
          userId,
          position: (last.position ?? 0) + 1,
        });
        return;
      }
    }

    const list = await tx
      .select({
        id: talks.id,
        userId: talks.userId,
        position: talks.position,
        status: talks.status,
      })
      .from(talks)
      .where(inEvent)
      .orderBy(talks.position);
    const talk = list.find((item) => item.id === op.id);
    requireCondition(talk, changed);
    const mine = talk.userId === userId;
    const target = eq(talks.id, talk.id);
    const pending = isPending(talk.status);

    switch (op.type) {
      case "edit":
        requireCondition(mine && pending);
        await tx.update(talks).set(op.fields).where(target);
        return;
      case "cancel":
        requireCondition((mine || host) && pending);
        await tx.delete(talks).where(target);
        if (talk.status === "called")
          await syncHostPermissions(tx, eventId, state.hostId);
        return;
      case "move": {
        requireCondition(host && pending);
        const queue = list.filter((item) => isPending(item.status));
        const other =
          queue[queue.indexOf(talk) + (op.direction === "up" ? -1 : 1)];
        requireCondition(other, changed);
        await tx.update(talks).set({ position: other.position }).where(target);
        await tx
          .update(talks)
          .set({ position: talk.position })
          .where(eq(talks.id, other.id));
        return;
      }
      case "call":
        requireCondition(host && state.live && pending);
        requireCondition(
          !list.some((item) => item.status === "presenting"),
          "発表中は指名できません",
        );
        await tx
          .update(talks)
          .set({ status: "waiting" })
          .where(and(inEvent, eq(talks.status, "called")));
        await tx.update(talks).set({ status: "called" }).where(target);
        await syncHostPermissions(tx, eventId, state.hostId);
        return;
      case "uncall":
        requireCondition(host && state.live && talk.status === "called");
        await tx.update(talks).set({ status: "waiting" }).where(target);
        await syncHostPermissions(tx, eventId, state.hostId);
        return;
      case "start":
        requireCondition(state.live && mine && talk.status === "called");
        await tx.update(talks).set({ status: "presenting" }).where(target);
        await tx.update(venue).set({ lastTalkId: talk.id }).where(current);
        await media.update(eventId, userId, host, true);
        return;
      case "finish": {
        requireCondition(
          state.live && (mine || host) && talk.status === "presenting",
        );
        const speaker = await member(tx, talk.userId, state.hostId);
        await tx.update(talks).set({ status: "done" }).where(target);
        await syncHostPermissions(tx, eventId, state.hostId);
        if (!speaker.isHost)
          await media.update(eventId, speaker.id, false, false, true);
        return;
      }
    }
  });
}
