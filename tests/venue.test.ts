import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { dayKey, fromJapanTime, japanTime, shiftDay } from "../src/calendar";
import type { Operation } from "../src/model";
import { media } from "../src/server/livekit";
import { temporaryDatabase } from "./database";

vi.mock("../src/server/livekit", () => ({
  media: { open: vi.fn(), close: vi.fn(), ticket: vi.fn(), update: vi.fn() },
}));

describe.skipIf(!process.env.DATABASE_URL)("会場の管理（PostgreSQL）", () => {
  let db: Awaited<ReturnType<typeof temporaryDatabase>>;
  let api: typeof import("../src/server/event");
  let calendar: typeof import("../src/server/calendar");
  let eventId: string;
  const readEvent = async (userId: string, id?: string) => {
    const result = await api.readEvent(userId, id);
    if (!result) {
      throw new Error(`イベントが存在しません: ${id ?? "current"}`);
    }
    return result;
  };
  const run = (userId: string, operation: Operation) =>
    api.execute(userId, { eventId, operation });
  const state = () => readEvent("host");
  const fields = (title: string) => ({ title, description: "", link: "" });
  const register = (userId: string, title: string) =>
    run(userId, { type: "register", fields: fields(title) });

  async function scheduleNow(hostId = "host") {
    const { rows } = await db.pool.query(
      `insert into venue (host_id, starts_at, ends_at)
       values ($1, now() - interval '1 minute', now() + interval '1 hour') returning event_id`,
      [hostId],
    );
    eventId = rows[0].event_id;
  }

  beforeAll(async () => {
    db = await temporaryDatabase();
    vi.stubEnv("DATABASE_URL", db.url);
    api = await import("../src/server/event");
    calendar = await import("../src/server/calendar");
    await db.pool.query(`insert into "user" (id, name, username, email, is_host) values
      ('host','司会者','shared','host@example.org',true),
      ('a','登壇者','speaker','speaker@example.org',false),
      ('b','視聴者','shared','viewer@example.org',false)`);
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    await db.pool.query(
      "truncate session, talk, comment; delete from venue where id <> 1",
    );
  });
  afterAll(async () => {
    if (api) await (await import("../src/server/db")).pool.end();
    await db?.close();
    vi.unstubAllEnvs();
  });

  describe("カレンダーのイベント", () => {
    const tomorrow = shiftDay(dayKey(new Date()), 1);
    const slot = (name: string, start: string, end: string) => ({
      name,
      startsAt: `${tomorrow}T${start}`,
      endsAt: `${tomorrow}T${end}`,
    });
    const first = slot("昼の部", "12:00", "13:00");
    const second = slot("午後の部", "13:00", "14:00");
    const reserve = (id: string, fields = first) =>
      calendar.changeSchedule(id, { type: "create", fields });
    const list = () => calendar.readCalendar("a", tomorrow);

    it("未ログインでも予定を取得でき、司会者名と編集権限は返さない", async () => {
      await reserve("a");
      expect(await calendar.readCalendar(undefined, tomorrow)).toMatchObject([
        { eventName: first.name, hostName: "", mine: false },
      ]);
      expect(await list()).toMatchObject([
        { eventName: first.name, hostName: "登壇者", mine: true },
      ]);
    });

    it("イベントがなければ旧司会を含めて誰も司会にならず、会場の操作もできない", async () => {
      for (const id of ["host", "a", "b"]) {
        const empty = await api.readEvent(id);
        expect(empty).toMatchObject({
          live: false,
          schedule: null,
          me: { isHost: false },
          talks: [],
        });
        eventId = empty!.eventId;
        expect(await api.readEvent(id, eventId)).toBeNull();
        await expect(run(id, { type: "open" })).rejects.toThrow();
        await expect(
          run(id, { type: "rename", name: "無効" }),
        ).rejects.toThrow();
        await expect(run(id, { type: "sync" })).rejects.toThrow();
        await expect(api.join(id, eventId)).rejects.toThrow();
        await expect(register(id, "イベント未設定")).rejects.toThrow();
      }
      expect(media.open).not.toHaveBeenCalled();
      expect(media.update).not.toHaveBeenCalled();
      expect(media.ticket).not.toHaveBeenCalled();
    });

    it("複数のイベントを指定して、それぞれに登壇登録できる", async () => {
      await reserve("a", first);
      await reserve("b", second);
      const [early, later] = await list();

      eventId = later.eventId;
      await expect(readEvent("a", later.eventId)).resolves.toMatchObject({
        eventId: later.eventId,
        talks: [],
      });
      await register("a", "午後の発表");
      expect(await readEvent("a", later.eventId)).toMatchObject({
        talks: [{ title: "午後の発表" }],
      });

      eventId = early.eventId;
      await register("b", "昼の発表");
      expect(await readEvent("b", early.eventId)).toMatchObject({
        talks: [{ title: "昼の発表" }],
      });
      expect(await readEvent("b", later.eventId)).toMatchObject({
        talks: [{ title: "午後の発表" }],
      });
    });

    it("イベント未設定の会場は DB でも開催中にできない", async () => {
      await expect(
        db.pool.query("update venue set live = true where id = 1"),
      ).rejects.toMatchObject({ constraint: "live_requires_schedule" });
    });

    it("最後の予定が取り消されるか、未開催で期限が過ぎると司会がいなくなる", async () => {
      await reserve("a");
      const scheduled = await readEvent("a");
      expect(scheduled.me.isHost).toBe(true);
      await calendar.changeSchedule("a", {
        type: "delete",
        eventId: scheduled.eventId,
      });
      expect(await readEvent("a")).toMatchObject({
        schedule: null,
        me: { isHost: false },
      });
      expect((await state()).me.isHost).toBe(false);
      await scheduleNow();
      expect((await state()).me.isHost).toBe(true);
      await db.pool.query(
        "update venue set ends_at = now() where event_id = $1",
        [eventId],
      );
      expect(await state()).toMatchObject({
        schedule: null,
        me: { isHost: false },
      });
      await expect(run("host", { type: "open" })).rejects.toThrow();
    });

    it("同時予約と変更時の部分重複・包含を拒否し、終了直後から次のイベントを開ける", async () => {
      const results = await Promise.allSettled([reserve("a"), reserve("b")]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(
        results.find((r) => r.status === "rejected")?.reason.message,
      ).toContain("重なっています");
      await reserve("b", second);
      const [, later] = await list();
      for (const overlap of [
        slot("部分", "11:30", "12:01"),
        slot("包含", "11:30", "14:00"),
        slot("内側", "12:30", "12:45"),
      ]) {
        await expect(reserve("a", overlap)).rejects.toThrow("重なっています");
        await expect(
          calendar.changeSchedule("b", {
            type: "update",
            eventId: later.eventId,
            fields: overlap,
          }),
        ).rejects.toThrow("重なっています");
      }
      expect((await list()).map((e) => e.eventName)).toEqual([
        "昼の部",
        "午後の部",
      ]);
    });

    it("日をまたぐ予定を翌日にも表示し、過去の予約は拒否する", async () => {
      const next = shiftDay(tomorrow, 1);
      await reserve("a", { ...first, endsAt: `${next}T01:00` });
      expect(await calendar.readCalendar("b", next)).toMatchObject([
        { eventName: first.name, mine: false },
      ]);
      await expect(
        reserve("b", {
          ...second,
          startsAt: `${next}T00:00`,
          endsAt: `${next}T03:00`,
        }),
      ).rejects.toThrow("重なっています");
      await expect(
        reserve("b", { ...second, startsAt: "2001-01-01T00:00" }),
      ).rejects.toThrow("過ぎています");
    });

    it("開始が遅れたイベントは時間を過ぎたら次のイベントに会場を譲る", async () => {
      await reserve("a");
      await reserve("b", second);
      const [early, later] = await list();
      eventId = early.eventId;
      const startsAt = japanTime(new Date(Date.now() - 60 * 60_000));
      await db.pool.query(
        "update venue set starts_at = $1 where event_id = $2",
        [fromJapanTime(startsAt), eventId],
      );
      await calendar.changeSchedule("a", {
        type: "update",
        eventId,
        fields: { ...first, startsAt, name: "開始待ち" },
      });
      expect((await state()).eventName).toBe("開始待ち");
      await db.pool.query(
        "update venue set ends_at = now() where event_id = $1",
        [eventId],
      );
      expect((await state()).eventId).toBe(later.eventId);
      expect(await api.readEvent("a", eventId)).toBeNull();
      expect(
        (await calendar.readCalendar("a", startsAt.slice(0, 10)))[0].ended,
      ).toBe(true);
      await expect(run("a", { type: "open" })).rejects.toThrow();
      expect(media.open).not.toHaveBeenCalled();
    });

    it("未開催のまま期限を過ぎたイベントは主催者だけが登録と順番を保って延期できる", async () => {
      await scheduleNow("a");
      await register("b", "一人目");
      await register("host", "二人目");
      const before = (await state()).talks;
      await db.pool.query(
        "update venue set ends_at = now() where event_id = $1",
        [eventId],
      );
      expect(await api.readEvent("a", eventId)).toBeNull();
      await expect(register("a", "期限後")).rejects.toThrow();
      await expect(run("a", { type: "open" })).rejects.toThrow();
      const update = { type: "update", eventId, fields: first } as const;
      await expect(calendar.changeSchedule("b", update)).rejects.toThrow(
        "権限",
      );
      await reserve("b", second);
      await expect(
        calendar.changeSchedule("a", { ...update, fields: second }),
      ).rejects.toThrow("重なっています");
      await calendar.changeSchedule("a", update);
      expect(await state()).toMatchObject({ eventId, talks: before });
      expect((await readEvent("a")).me.isHost).toBe(true);
    });

    it("旧会場の登壇登録は新しいイベントに表示されず、閉会しても残る", async () => {
      const legacy = await state();
      await db.pool.query(
        `insert into talk (event_id, user_id, title, position)
           values ($1, 'a', '旧登録', 1)`,
        [legacy.eventId],
      );
      expect((await state()).talks).toEqual([]);
      await scheduleNow();
      await register("a", "今回の発表");
      await run("host", { type: "open" });
      expect((await state()).talks).toMatchObject([{ title: "今回の発表" }]);
      await run("host", { type: "close" });
      expect(
        (await db.pool.query("select event_id, title from talk")).rows,
      ).toEqual([{ event_id: legacy.eventId, title: "旧登録" }]);
    });

    it("主催者だけが編集・取り消しでき、そのイベントの登壇登録だけを削除する", async () => {
      await reserve("a");
      await reserve("b", second);
      const [early, later] = await list();
      expect(early).toMatchObject({
        hostName: "登壇者",
        mine: true,
        live: false,
        ended: false,
      });
      expect(early).not.toHaveProperty("hostId");
      expect(later.mine).toBe(false);
      eventId = early.eventId;
      await register("b", "昼の発表");
      const update = {
        type: "update",
        eventId,
        fields: slot("変更後", "11:30", "12:30"),
      } as const;
      await expect(calendar.changeSchedule("b", update)).rejects.toThrow(
        "権限",
      );
      await calendar.changeSchedule("a", update);
      expect((await list())[0]).toMatchObject({ eventId, eventName: "変更後" });
      await expect(run("a", { type: "open" })).rejects.toThrow("開始日時");
      await expect(
        calendar.changeSchedule("host", { type: "delete", eventId }),
      ).rejects.toThrow("権限");
      await calendar.changeSchedule("a", { type: "delete", eventId });
      expect(await api.readEvent("a", eventId)).toBeNull();
      await expect(register("b", "削除済み")).rejects.toThrow();
      expect((await db.pool.query("select * from talk")).rowCount).toBe(0);
      expect((await state()).eventId).toBe(later.eventId);
      await reserve("b");
    });

    it("主催者の変更で登壇登録を残し、元の主催者から管理権限を外す", async () => {
      await reserve("host");
      eventId = (await state()).eventId;
      await register("b", "登録済みの発表");
      const update = {
        type: "update",
        eventId,
        fields: { ...first, hostUser: "speaker" },
      } as const;
      await expect(calendar.changeSchedule("a", update)).rejects.toThrow(
        "権限",
      );
      await calendar.changeSchedule("host", update);
      expect(await list()).toMatchObject([{ hostName: "登壇者", mine: true }]);
      expect(await state()).toMatchObject({
        me: { isHost: false },
        talks: [{ title: "登録済みの発表" }],
      });
      await expect(calendar.changeSchedule("host", update)).rejects.toThrow(
        "権限",
      );
      const cancel = { type: "delete", eventId } as const;
      await expect(calendar.changeSchedule("host", cancel)).rejects.toThrow(
        "権限",
      );
      await expect(
        run("host", { type: "rename", name: "変更不可" }),
      ).rejects.toThrow("権限");
      await run("a", { type: "rename", name: "変更後" });
      await calendar.changeSchedule("a", cancel);
      expect(await list()).toEqual([]);
    });

    it("主催者候補は一人に特定できるユーザー名と表示名だけを返す", async () => {
      expect(await calendar.readHostCandidates()).toStrictEqual([
        { username: "speaker", name: "登壇者" },
      ]);
    });

    it("表示名や重複するユーザー名で主催者を指定すると予定を変更しない", async () => {
      await reserve("a");
      eventId = (await state()).eventId;
      for (const hostUser of ["視聴者", "shared"]) {
        await expect(
          calendar.changeSchedule("a", {
            type: "update",
            eventId,
            fields: { ...second, hostUser },
          }),
        ).rejects.toThrow("主催者");
      }
      expect(await list()).toMatchObject([
        { eventName: first.name, mine: true },
      ]);
    });

    it("イベントごとに司会・登壇・配信権限を分離し、閉会時に次のイベントの登壇登録を残す", async () => {
      await reserve("b", second);
      eventId = (await state()).eventId;
      await register("a", "次回の発表");
      const nextId = eventId;
      const [nextTalk] = (await state()).talks;
      await calendar.changeSchedule("host", {
        type: "create",
        fields: { ...first, hostUser: "speaker" },
      });
      eventId = (await state()).eventId;
      expect((await readEvent("a", nextId))?.me.isHost).toBe(false);
      expect((await readEvent("a")).me.isHost).toBe(true);
      expect((await state()).me.isHost).toBe(false);
      expect((await state()).talks).toEqual([]);
      await expect(
        run("a", { type: "cancel", id: nextTalk.id }),
      ).rejects.toThrow();
      await db.pool.query(
        "update venue set starts_at = now() - interval '1 minute' where event_id = $1",
        [eventId],
      );
      await expect(run("host", { type: "open" })).rejects.toThrow("権限");
      await run("a", { type: "open" });
      await run("a", { type: "sync" });
      expect(media.update).toHaveBeenLastCalledWith(
        eventId,
        "a",
        true,
        false,
        false,
        true,
      );
      await run("b", { type: "sync" });
      expect(media.update).toHaveBeenLastCalledWith(
        eventId,
        "b",
        false,
        false,
        false,
      );
      await run("a", { type: "comment", body: "開会" });
      expect(await api.readComments(eventId)).toMatchObject([{ isHost: true }]);
      expect(await api.readComments(nextId)).toEqual([]);
      expect(await api.readView()).toStrictEqual({
        eventId,
        eventName: first.name,
        live: true,
        lastTalkId: null,
        talkTitle: null,
      });
      await expect(
        calendar.changeSchedule("a", { type: "delete", eventId }),
      ).rejects.toThrow("開催中");
      await expect(run("b", { type: "close" })).rejects.toThrow("権限");
      await run("a", { type: "close" });
      await expect(run("a", { type: "open" })).rejects.toThrow();
      expect(await readEvent("b")).toMatchObject({
        eventId: nextId,
        me: { isHost: true },
        talks: [{ title: "次回の発表" }],
      });
      expect((await readEvent("a")).me.isHost).toBe(false);
      expect((await api.readView()).eventId).toBe(nextId);

      // 次回の開始時刻に進める。前回の司会にはマイク権限を引き継がない。
      await db.pool.query(
        "update venue set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' where event_id = $1",
        [eventId],
      );
      eventId = nextId;
      await db.pool.query(
        "update venue set starts_at = now() - interval '1 minute' where event_id = $1",
        [eventId],
      );
      await run("b", { type: "open" });
      await run("a", { type: "sync" });
      expect(media.update).toHaveBeenLastCalledWith(
        eventId,
        "a",
        false,
        false,
        false,
      );
      await run("b", { type: "sync" });
      expect(media.update).toHaveBeenLastCalledWith(
        eventId,
        "b",
        true,
        false,
        false,
        true,
      );
      await expect(run("a", { type: "close" })).rejects.toThrow("権限");
    });

    it("終了予定時刻を過ぎても、開催中のイベントの司会が閉会するまで次のイベントを開けない", async () => {
      await scheduleNow();
      await register("b", "本日の発表");
      await run("host", { type: "open" });
      await run("a", { type: "comment", body: "こんばんは" });
      await db.pool.query(
        "update venue set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' where event_id = $1",
        [eventId],
      );
      await reserve("a");
      const [upcoming] = await list();
      await db.pool.query(
        "update venue set starts_at = now() - interval '1 minute' where event_id = $1",
        [upcoming.eventId],
      );
      const runNext = (operation: Operation) =>
        api.execute("a", { eventId: upcoming.eventId, operation });
      await expect(runNext({ type: "open" })).rejects.toThrow("別のイベント");
      expect(media.open).toHaveBeenCalledTimes(1);
      await expect(runNext({ type: "close" })).rejects.toThrow();
      await expect(run("a", { type: "close" })).rejects.toThrow("権限");
      expect(media.close).not.toHaveBeenCalled();
      await run("host", { type: "close" });
      expect(media.close).toHaveBeenCalledExactlyOnceWith(eventId);
      expect((await db.pool.query("select * from talk")).rowCount).toBe(0);
      expect((await db.pool.query("select * from comment")).rowCount).toBe(0);
      await expect(
        calendar.changeSchedule("host", {
          type: "update",
          eventId,
          fields: second,
        }),
      ).rejects.toThrow();
      await expect(
        calendar.changeSchedule("host", { type: "delete", eventId }),
      ).rejects.toThrow();
      await runNext({ type: "open" });
      await expect(run("host", { type: "close" })).rejects.toThrow();
      expect(media.close).toHaveBeenCalledTimes(1);
      expect(await state()).toMatchObject({
        eventId: upcoming.eventId,
        live: true,
      });
    });
  });

  it("開会前の配信やコメントを禁止し、開閉の操作は司会に限定する", async () => {
    await scheduleNow();
    await expect(api.join("a", eventId)).rejects.toThrow();
    await expect(
      run("b", { type: "comment", body: "まだ？" }),
    ).rejects.toThrow();
    await expect(run("a", { type: "open" })).rejects.toThrow();
    expect(media.open).not.toHaveBeenCalled();
    await run("host", { type: "open" });
    await expect(run("host", { type: "open" })).rejects.toThrow();
    await expect(run("a", { type: "close" })).rejects.toThrow();
    expect(media.open).toHaveBeenCalledExactlyOnceWith(eventId);
    expect(media.close).not.toHaveBeenCalled();
    await api.join("b", eventId);
    expect(media.ticket).toHaveBeenCalledWith(eventId, "b");
  });

  it("公開画面では開催中だけ匿名で入室でき、発表中のタイトルと直近の弾幕だけを取得する", async () => {
    await scheduleNow();
    await register("a", "発表 A");
    await register("b", "発表 B");
    const [{ id }] = (await state()).talks;
    await expect(api.join(null, eventId)).rejects.toThrow();
    expect(media.ticket).not.toHaveBeenCalled();
    expect(await api.readView()).toStrictEqual({
      eventId,
      eventName: "UniProject LT大会",
      live: false,
      lastTalkId: null,
      talkTitle: null,
    });
    await run("host", { type: "open" });
    await api.join(null, eventId);
    expect(media.ticket).toHaveBeenCalledExactlyOnceWith(eventId, null);
    await run("host", { type: "call", id });
    expect((await api.readView()).talkTitle).toBeNull();
    await run("a", { type: "start", id });
    expect(await api.readView()).toMatchObject({
      live: true,
      lastTalkId: id,
      talkTitle: "発表 A",
    });
    await run("b", { type: "comment", body: "過去のコメント" });
    await db.pool.query(
      "update comment set created_at = now() - interval '1 minute'",
    );
    await run("host", { type: "comment", body: "開始" });
    await run("b", { type: "comment", body: "拍手" });
    expect(await api.readDanmaku(eventId)).toStrictEqual([
      { id: expect.any(Number), body: "開始" },
      { id: expect.any(Number), body: "拍手" },
    ]);
    expect(await api.readComments(eventId)).toHaveLength(3);
    expect(await api.readDanmaku(crypto.randomUUID())).toEqual([]);
    await run("a", { type: "finish", id });
    expect(await api.readView()).toMatchObject({
      lastTalkId: id,
      talkTitle: null,
    });
    await run("host", { type: "close" });
    expect(await api.readDanmaku(eventId)).toEqual([]);
    await expect(api.join(null, eventId)).rejects.toThrow();
  });

  it("司会だけが開会前と開催中にイベント名を変更でき、次回には引き継がない", async () => {
    await scheduleNow();
    const rename = (id: string, name: string) =>
      run(id, { type: "rename", name });
    expect((await state()).eventName).toBe("UniProject LT大会");
    await expect(rename("a", "無効")).rejects.toThrow();
    await rename("host", "冬のLTイベント");
    expect((await readEvent("a")).eventName).toBe("冬のLTイベント");
    await run("host", { type: "open" });
    expect((await state()).eventName).toBe("冬のLTイベント");
    await expect(rename("b", "無効")).rejects.toThrow();
    await rename("host", "第2回 冬のLTイベント");
    expect(await readEvent("b")).toMatchObject({
      eventId,
      live: true,
      eventName: "第2回 冬のLTイベント",
    });
    expect(media.open).toHaveBeenCalledTimes(1);
    expect(media.close).not.toHaveBeenCalled();
    await run("host", { type: "close" });
    await expect(rename("host", "前回のタブ")).rejects.toThrow();
    expect((await state()).eventName).toBe("UniProject LT大会");
  });

  it("複数登録、編集、並べ替え、キャンセルの権限を確認する", async () => {
    await scheduleNow();
    await register("a", "1");
    await register("a", "2");
    const [first, second] = (await state()).talks;
    expect(first).not.toHaveProperty("userId");
    expect(first.mine).toBe(false);
    expect((await readEvent("a")).talks[0].mine).toBe(true);
    const id = first.id;
    await expect(run("b", { type: "cancel", id })).rejects.toThrow();
    await expect(
      run("host", { type: "edit", id, fields: fields("他人") }),
    ).rejects.toThrow();
    await run("a", { type: "edit", id, fields: fields("修正") });
    await expect(
      run("a", { type: "move", id, direction: "down" }),
    ).rejects.toThrow();
    await run("host", { type: "move", id, direction: "down" });
    expect((await state()).talks.map((t) => t.title)).toEqual(["2", "修正"]);
    await run("a", { type: "cancel", id });
    await run("host", { type: "cancel", id: second.id });
    expect((await state()).talks).toHaveLength(0);
  });

  it("指名変更・解除後も本人だけが一度だけ開始でき、司会が強制終了できる", async () => {
    await scheduleNow();
    await run("host", { type: "open" });
    await register("a", "A");
    await register("host", "H");
    const [a, h] = (await state()).talks;
    await expect(run("b", { type: "call", id: a.id })).rejects.toThrow();
    await run("host", { type: "call", id: h.id });
    await run("host", { type: "uncall", id: h.id });
    await expect(run("host", { type: "start", id: h.id })).rejects.toThrow();
    await run("host", { type: "call", id: h.id });
    await run("host", { type: "call", id: a.id });
    await expect(run("host", { type: "start", id: a.id })).rejects.toThrow();
    await expect(run("host", { type: "start", id: h.id })).rejects.toThrow();
    await run("a", { type: "sync" });
    expect(media.update).toHaveBeenLastCalledWith(
      eventId,
      "a",
      false,
      false,
      false,
    );
    const starts = await Promise.allSettled([
      run("a", { type: "start", id: a.id }),
      run("a", { type: "start", id: a.id }),
    ]);
    expect(starts.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    expect(media.update).toHaveBeenLastCalledWith(eventId, "a", false, true);
    await expect(run("host", { type: "call", id: h.id })).rejects.toThrow();
    await expect(run("a", { type: "cancel", id: a.id })).rejects.toThrow();
    await expect(run("b", { type: "finish", id: a.id })).rejects.toThrow();
    await run("host", { type: "finish", id: a.id });
    expect(media.update).toHaveBeenLastCalledWith(
      eventId,
      "a",
      false,
      false,
      true,
    );
    await expect(run("host", { type: "cancel", id: a.id })).rejects.toThrow();
    await run("host", { type: "call", id: h.id });
    expect((await state()).lastTalkId).toBe(a.id);
    await run("host", { type: "start", id: h.id });
    expect((await state()).lastTalkId).toBe(h.id);
    await run("host", { type: "finish", id: h.id });
    expect(media.update).toHaveBeenLastCalledWith(
      eventId,
      "host",
      true,
      false,
      true,
      true,
    );
    expect((await state()).talks.map((t) => t.status)).toEqual([
      "done",
      "done",
    ]);
  });

  it("LiveKit の権限変更や閉室に失敗したら DB を巻き戻す", async () => {
    await scheduleNow();
    await run("host", { type: "open" });
    await register("a", "A");
    const [{ id }] = (await state()).talks;
    await run("host", { type: "call", id });
    vi.mocked(media.update).mockRejectedValueOnce(new Error("offline"));
    await expect(run("a", { type: "start", id })).rejects.toThrow("offline");
    expect((await state()).talks[0].status).toBe("called");
    vi.mocked(media.close).mockRejectedValueOnce(new Error("offline"));
    await expect(run("host", { type: "close" })).rejects.toThrow("offline");
    expect((await state()).live).toBe(true);
  });

  it("旧司会も他の人が設定したイベントでは登壇者の権限だけを受け取る", async () => {
    await scheduleNow("a");
    await register("host", "A");
    const [{ id }] = (await state()).talks;
    await run("a", { type: "open" });
    await run("host", { type: "sync" });
    expect(media.update).toHaveBeenLastCalledWith(
      eventId,
      "host",
      false,
      false,
      false,
    );
    await run("a", { type: "call", id });
    await run("host", { type: "start", id });
    await run("host", { type: "sync" });
    expect(media.update).toHaveBeenLastCalledWith(
      eventId,
      "host",
      false,
      true,
      false,
    );
    await expect(run("host", { type: "close" })).rejects.toThrow();
    await run("host", { type: "finish", id });
    expect(media.update).toHaveBeenLastCalledWith(
      eventId,
      "host",
      false,
      false,
      true,
    );
  });

  it("投稿時のサーバー情報を使い、閉会後は司会権限を解除してユーザーとセッションを残す", async () => {
    await scheduleNow();
    await db.pool.query(
      `insert into session (id, token, user_id, expires_at) values ('s','test','host',now() + interval '1 hour')`,
    );
    await register("a", "A");
    await run("host", { type: "open" });
    await run("host", { type: "comment", body: "開始" });
    await run("b", { type: "comment", body: "拍手" });
    const history = await api.readComments(eventId);
    expect(history).toMatchObject([
      { author: "司会者", isHost: true, body: "開始" },
      { author: "視聴者", isHost: false, body: "拍手" },
    ]);
    expect(history[0]).not.toHaveProperty("userId");
    expect(await api.readComments(eventId, history[0].id)).toEqual([
      history[1],
    ]);
    expect(await api.readComments(eventId, history[1].id)).toEqual([]);
    expect(await api.readComments(crypto.randomUUID(), history[0].id)).toEqual(
      [],
    );
    expect(
      (await db.pool.query("select user_id from comment order by id")).rows,
    ).toEqual([{ user_id: "host" }, { user_id: "b" }]);
    await run("host", { type: "close" });
    expect(media.close).toHaveBeenCalledWith(eventId);
    const next = await state();
    expect(next).toMatchObject({
      live: false,
      schedule: null,
      talks: [],
      lastTalkId: null,
      me: { isHost: false },
    });
    expect(next.eventId).not.toBe(eventId);
    expect((await db.pool.query("select * from comment")).rowCount).toBe(0);
    expect((await db.pool.query("select * from session")).rowCount).toBe(1);
    expect((await db.pool.query('select * from "user"')).rowCount).toBe(3);
    await expect(register("a", "前回のタブ")).rejects.toThrow();
    eventId = next.eventId;
    await expect(run("host", { type: "open" })).rejects.toThrow();
    expect(await api.readComments(eventId)).toEqual([]);
  });
});
