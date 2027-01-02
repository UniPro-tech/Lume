import {
  and,
  DrizzleQueryError,
  eq,
  gt,
  isNotNull,
  lt,
  type SQL,
  sql,
} from "drizzle-orm";
import { fromJapanTime, shiftDay } from "../calendar";
import type { ScheduleCommand } from "../model";
import { db } from "./db";
import {
  currentOrUpcoming,
  lockSchedule,
  requireCondition,
  VenueError,
} from "./event";
import { user, venue } from "./schema";

export function readHostCandidates() {
  // 表示名が同じでも選べるよう、ユーザー名で一人に特定できる候補だけを返す。
  return db
    .select({
      username: sql<string>`${user.username}`,
      name: sql<string>`min(${user.name})`,
    })
    .from(user)
    .where(isNotNull(user.username))
    .groupBy(user.username)
    .having(sql`count(*) = 1`)
    .orderBy(user.username);
}

export function readCalendar(userId: string | undefined, from: string) {
  const start = fromJapanTime(`${from}T00:00`);
  const end = fromJapanTime(`${shiftDay(from, 42)}T00:00`);
  return readScheduledEvents(
    userId,
    and(lt(venue.startsAt, end), gt(venue.endsAt, start)),
  );
}

export function readUpcomingEvents(userId: string) {
  return readScheduledEvents(userId, currentOrUpcoming);
}

async function readScheduledEvents(
  userId: string | undefined,
  condition: SQL | undefined,
) {
  const events = await db
    .select({
      eventId: venue.eventId,
      eventName: venue.eventName,
      startsAt: venue.startsAt,
      endsAt: venue.endsAt,
      hostName: userId ? user.name : sql<string>`''`,
      mine: userId
        ? sql<boolean>`${venue.hostId} = ${userId}`
        : sql<boolean>`false`,
      live: venue.live,
      closed: venue.closed,
      ended: sql<boolean>`${venue.closed} OR (NOT ${venue.live} AND ${venue.endsAt} <= now())`,
    })
    .from(venue)
    .innerJoin(user, eq(user.id, venue.hostId))
    .where(condition)
    .orderBy(venue.startsAt);
  return events.map(({ startsAt, endsAt, ...event }) => {
    requireCondition(startsAt && endsAt);
    return { ...event, startsAt, endsAt };
  });
}

export async function changeSchedule(userId: string, command: ScheduleCommand) {
  try {
    await db.transaction(async (tx) => {
      let previousStart: Date | null = null;
      if (command.type !== "create") {
        const state = await lockSchedule(tx, command.eventId);
        requireCondition(state.hostId === userId);
        requireCondition(
          !state.live,
          "開催中のイベントは変更・取り消しできません",
        );
        if (command.type === "delete") {
          await tx.delete(venue).where(eq(venue.eventId, command.eventId));
          return;
        }
        if (state.endsAt && state.endsAt > new Date())
          previousStart = state.startsAt;
      }
      const { name, startsAt, endsAt, hostUser } = command.fields;
      const start = fromJapanTime(startsAt);
      const end = fromJapanTime(endsAt);
      requireCondition(start < end, "終了日時は開始日時より後にしてください");
      const now = Date.now();
      requireCondition(
        start.getTime() === previousStart?.getTime() ||
          start.getTime() >= Math.floor(now / 60_000) * 60_000,
        "開始日時が過ぎています",
      );
      requireCondition(end.getTime() > now, "終了日時が過ぎています");
      let hostId = userId;
      if (hostUser) {
        const matches = await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.username, hostUser))
          .limit(2);
        requireCondition(
          matches.length > 0,
          "主催者が見つかりません。ユーザー名を確認し、相手に Lume への再ログインをお願いしてください",
        );
        requireCondition(
          matches.length === 1,
          "同じユーザー名の人が複数いるため、主催者を特定できません",
        );
        hostId = matches[0].id;
      }
      const values = { eventName: name, startsAt: start, endsAt: end, hostId };
      if (command.type === "create") {
        await tx.insert(venue).values(values);
      } else {
        await tx
          .update(venue)
          .set(values)
          .where(eq(venue.eventId, command.eventId));
      }
    });
  } catch (error) {
    if (
      error instanceof DrizzleQueryError &&
      error.cause &&
      "constraint" in error.cause &&
      error.cause.constraint === "no_overlapping_events"
    ) {
      throw new VenueError(
        "他のイベントと時間が重なっています。日時を変更してください",
      );
    }
    throw error;
  }
}
