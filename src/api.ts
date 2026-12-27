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
  scheduleCommand,
} from "./model";
import { auth, configured } from "./server/auth";
import {
  changeSchedule,
  readCalendar,
  readHostCandidates,
} from "./server/calendar";
import {
  execute,
  join,
  readComments,
  readDanmaku,
  readEvent,
  readVenue,
  readView,
  VenueError,
} from "./server/venue";

const protectResponse = createMiddleware({ type: "function" }).server(
  async ({ next, serverFnMeta }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    try {
      return await next();
    } catch (error) {
      if (error instanceof VenueError) throw error;
      // DB エラーには SQL や投稿本文も含まれるため、ログと応答にそのまま載せない。
      console.error(
        "会場の処理に失敗しました",
        serverFnMeta.name,
        error instanceof Error ? error.name : "UnknownError",
      );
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

export const getVenue = api({ method: "GET" }).handler(async () => {
  const id = await currentUser();
  return { configured, state: id ? await readVenue(id) : null };
});

export const getEvent = api({ method: "GET" })
  .validator(eventInput)
  .handler(async ({ data }) => readEvent(await requireUser(), data.eventId));

export const getCalendar = api({ method: "GET" })
  .validator(calendarInput)
  .handler(async ({ data }) => readCalendar(await requireUser(), data.from));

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
  .validator(eventInput)
  .handler(async ({ data }) => join(await requireUser(), data.eventId));

export const getView = api({ method: "GET" }).handler(() => readView());

export const getDanmaku = api({ method: "GET" })
  .validator(eventInput)
  .handler(async ({ data }) => {
    return readDanmaku(data.eventId);
  });

// ログイン済みのタブから開いても /view では受信専用の接続を発行する。
export const getViewTicket = api({ method: "POST" })
  .validator(eventInput)
  .handler(({ data }) => join(null, data.eventId));

export type ViewState = Awaited<ReturnType<typeof getView>>;
export type Venue = NonNullable<Awaited<ReturnType<typeof getVenue>>["state"]>;
export type Talk = Venue["talks"][number];
export type CalendarEvent = Awaited<ReturnType<typeof getCalendar>>[number];
export type HostCandidate = Awaited<
  ReturnType<typeof getHostCandidates>
>[number];
