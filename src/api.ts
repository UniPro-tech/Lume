import { createMiddleware, createServerFn } from "@tanstack/react-start";
import {
  getRequestHeaders,
  setResponseHeader,
} from "@tanstack/react-start/server";
import {
  calendarInput,
  commandInput,
  commentsInput,
  eventInput,
  eventStrictInput,
  scheduleCommand,
} from "./model";
import { auth, configured } from "./server/auth";
import {
  changeSchedule,
  readCalendar,
  readHostCandidates,
  readUpcomingEvents,
} from "./server/calendar";
import {
  execute,
  join,
  readComments,
  readDanmaku,
  readEvent,
  readView,
  VenueError,
} from "./server/event";

const protectResponse = createMiddleware({ type: "function" }).server(
  async ({ next, serverFnMeta }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    try {
      return await next();
    } catch (error) {
      if (error instanceof VenueError) throw error;
      console.error("会場の処理に失敗しました", serverFnMeta.name, error);
      throw new Error(
        "操作に失敗しました。接続状態を確認してもう一度お試しください",
      );
    }
  },
);

const api = createServerFn().middleware([protectResponse]);

async function currentUser() {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  return session?.user.id;
}

async function requireUser() {
  const id = await currentUser();
  if (!id) throw new VenueError("ログインし直してください");
  return id;
}

export const getCurrentEvent = api({ method: "GET" }).handler(async () => {
  const id = await currentUser();
  if (!id) return { configured, state: null };
  const state = await readEvent(id);
  if (!state) throw new VenueError("会場の情報を取得できません");
  return { configured, state };
});

export const getEvent = api({ method: "GET" })
  .validator(eventInput.optional())
  .handler(async ({ data }) => readEvent(await requireUser(), data?.eventId));

export const getUpcomingEvents = api({ method: "GET" }).handler(async () =>
  readUpcomingEvents(await requireUser()),
);

export const getCalendar = api({ method: "GET" })
  .validator(calendarInput)
  .handler(async ({ data }) => readCalendar(await currentUser(), data.from));

export const getHostCandidates = api({ method: "GET" }).handler(async () => {
  await requireUser();
  return readHostCandidates();
});

export const getComments = api({ method: "GET" })
  .validator(commentsInput)
  .handler(async ({ data }) => {
    await requireUser();
    return readComments(data.eventId, data.afterId);
  });

async function perform(action: (userId: string) => Promise<void>) {
  try {
    await action(await requireUser());
    return { error: null };
  } catch (error) {
    if (error instanceof VenueError) return { error: error.message };
    throw error;
  }
}

export const runCommand = api({ method: "POST" })
  .validator(commandInput)
  .handler(({ data }) => perform((userId) => execute(userId, data)));

export const updateCalendar = api({ method: "POST" })
  .validator(scheduleCommand)
  .handler(({ data }) => perform((userId) => changeSchedule(userId, data)));

export const getTicket = api({ method: "POST" })
  .validator(eventStrictInput)
  .handler(async ({ data }) => join(await requireUser(), data.eventId));

export const getView = api({ method: "GET" }).handler(() => readView());

export const getDanmaku = api({ method: "GET" })
  .validator(eventStrictInput)
  .handler(async ({ data }) => {
    return readDanmaku(data.eventId);
  });

// ログイン済みのタブから開いても /view では受信専用の接続を発行する。
export const getViewTicket = api({ method: "POST" })
  .validator(eventStrictInput)
  .handler(({ data }) => join(null, data.eventId));

export type ViewState = Awaited<ReturnType<typeof getView>>;
export type Event = NonNullable<Awaited<ReturnType<typeof getEvent>>>;
export type Talk = Event["talks"][number];
export type CalendarEvent = Awaited<ReturnType<typeof getCalendar>>[number];
export type HostCandidate = Awaited<
  ReturnType<typeof getHostCandidates>
>[number];
