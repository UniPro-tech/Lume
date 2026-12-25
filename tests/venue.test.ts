import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Operation } from "../src/model";
import { media } from "../src/server/livekit";
import { temporaryDatabase } from "./database";

vi.mock("../src/server/livekit", () => ({
  media: { open: vi.fn(), close: vi.fn(), ticket: vi.fn(), update: vi.fn() },
}));

describe.skipIf(!process.env.DATABASE_URL)("会場の管理（PostgreSQL）", () => {
  let db: Awaited<ReturnType<typeof temporaryDatabase>>;
  let api: typeof import("../src/server/venue");
  let eventId: string;
  const run = (userId: string, operation: Operation) => api.execute(userId, { eventId, operation });
  const state = () => api.readVenue("host");
  const fields = (title: string) => ({ title, description: "", link: "" });
  const register = (userId: string, title: string) =>
    run(userId, { type: "register", fields: fields(title) });

  beforeAll(async () => {
    db = await temporaryDatabase();
    vi.stubEnv("DATABASE_URL", db.url);
    api = await import("../src/server/venue");
    await db.pool.query(`insert into "user" (id, name, email, is_host) values
      ('host','司会者','host@example.org',true),
      ('a','登壇者','speaker@example.org',false),
      ('b','視聴者','viewer@example.org',false)`);
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    await db.pool.query(`truncate session; update "user" set is_host=(id='host')`);
    await db.pool.query(
      "truncate talk, comment; update venue set live=false, last_talk_id=null, event_id=gen_random_uuid(), event_name=default",
    );
    eventId = (await state()).eventId;
  });
  afterAll(async () => {
    if (api) await (await import("../src/server/db")).pool.end();
    await db?.close();
    vi.unstubAllEnvs();
  });

  it("開会前の配信やコメントを禁止し、開閉の操作は司会に限定する", async () => {
    await expect(api.join("a", eventId)).rejects.toThrow();
    await expect(run("b", { type: "comment", body: "まだ？" })).rejects.toThrow();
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
    expect(await api.readView()).toMatchObject({ live: true, lastTalkId: id, talkTitle: "発表 A" });
    await run("b", { type: "comment", body: "過去のコメント" });
    await db.pool.query("update comment set created_at = now() - interval '1 minute'");
    await run("host", { type: "comment", body: "開始" });
    await run("b", { type: "comment", body: "拍手" });
    expect(await api.readDanmaku(eventId)).toStrictEqual([
      { id: expect.any(Number), body: "開始" },
      { id: expect.any(Number), body: "拍手" },
    ]);
    expect(await api.readComments(eventId)).toHaveLength(3);
    expect(await api.readDanmaku(crypto.randomUUID())).toEqual([]);
    await run("a", { type: "finish", id });
    expect(await api.readView()).toMatchObject({ lastTalkId: id, talkTitle: null });
    await run("host", { type: "close" });
    expect(await api.readDanmaku(eventId)).toEqual([]);
    await expect(api.join(null, eventId)).rejects.toThrow();
  });

  it("司会だけが開会前と開催中に大会名を変更でき、次回には引き継がない", async () => {
    const rename = (id: string, name: string) => run(id, { type: "rename", name });
    expect((await state()).eventName).toBe("UniProject LT大会");
    await expect(rename("a", "無効")).rejects.toThrow();
    await rename("host", "冬のLT大会");
    expect((await api.readVenue("a")).eventName).toBe("冬のLT大会");
    await run("host", { type: "open" });
    expect((await state()).eventName).toBe("冬のLT大会");
    await expect(rename("b", "無効")).rejects.toThrow();
    await rename("host", "第2回 冬のLT大会");
    expect(await api.readVenue("b")).toMatchObject({
      eventId,
      live: true,
      eventName: "第2回 冬のLT大会",
    });
    expect(media.open).toHaveBeenCalledTimes(1);
    expect(media.close).not.toHaveBeenCalled();
    await run("host", { type: "close" });
    await expect(rename("host", "前回のタブ")).rejects.toThrow();
    expect((await state()).eventName).toBe("UniProject LT大会");
  });

  it("複数登録、編集、並べ替え、キャンセルの権限を確認する", async () => {
    await register("a", "1");
    await register("a", "2");
    const [first, second] = (await state()).talks;
    expect(first).not.toHaveProperty("userId");
    expect(first.mine).toBe(false);
    expect((await api.readVenue("a")).talks[0].mine).toBe(true);
    const id = first.id;
    await expect(run("b", { type: "cancel", id })).rejects.toThrow();
    await expect(run("host", { type: "edit", id, fields: fields("他人") })).rejects.toThrow();
    await run("a", { type: "edit", id, fields: fields("修正") });
    await expect(run("a", { type: "move", id, direction: "down" })).rejects.toThrow();
    await run("host", { type: "move", id, direction: "down" });
    expect((await state()).talks.map((t) => t.title)).toEqual(["2", "修正"]);
    await run("a", { type: "cancel", id });
    await run("host", { type: "cancel", id: second.id });
    expect((await state()).talks).toHaveLength(0);
  });

  it("指名変更・解除後も本人だけが一度だけ開始でき、司会が強制終了できる", async () => {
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
    expect(media.update).toHaveBeenLastCalledWith(eventId, "a", false, false, false);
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
    expect(media.update).toHaveBeenLastCalledWith(eventId, "a", false, false, true);
    await expect(run("host", { type: "cancel", id: a.id })).rejects.toThrow();
    await run("host", { type: "call", id: h.id });
    expect((await state()).lastTalkId).toBe(a.id);
    await run("host", { type: "start", id: h.id });
    expect((await state()).lastTalkId).toBe(h.id);
    await run("host", { type: "finish", id: h.id });
    expect(media.update).toHaveBeenLastCalledWith(eventId, "host", true, false, true);
    expect((await state()).talks.map((t) => t.status)).toEqual(["done", "done"]);
  });

  it("LiveKit の権限変更や閉室に失敗したら DB を巻き戻す", async () => {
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

  it("配信中に司会を解除しても登壇者の権限は発表終了まで維持する", async () => {
    await register("a", "A");
    const [{ id }] = (await state()).talks;
    await run("host", { type: "open" });
    await api.setHost("a", true);
    await run("a", { type: "call", id });
    await run("a", { type: "start", id });
    await api.setHost("a", false);
    expect(media.update).toHaveBeenLastCalledWith(eventId, "a", false, true, true);
    await expect(run("a", { type: "close" })).rejects.toThrow();
    await run("a", { type: "finish", id });
    expect(media.update).toHaveBeenLastCalledWith(eventId, "a", false, false, true);
    vi.mocked(media.update).mockRejectedValueOnce(new Error("offline"));
    await expect(api.setHost("a", true)).rejects.toThrow("offline");
    expect((await api.readVenue("a")).me.isHost).toBe(false);
  });

  it("投稿時のサーバー情報を使い、閉会後はユーザー・司会権限とセッションだけ残す", async () => {
    await db.pool.query(
      `insert into session (id, token, user_id, expires_at) values ('s','test','host',now() + interval '1 hour')`,
    );
    await register("a", "A");
    await run("host", { type: "open" });
    await run("host", { type: "comment", body: "開始" });
    await run("b", { type: "comment", body: "拍手" });
    await api.setHost("b", true);
    expect(media.update).toHaveBeenCalledWith(eventId, "b", true, false, true);
    const history = await api.readComments(eventId);
    expect(history).toMatchObject([
      { author: "司会者", isHost: true, body: "開始" },
      { author: "視聴者", isHost: false, body: "拍手" },
    ]);
    expect(history[0]).not.toHaveProperty("userId");
    expect(await api.readComments(eventId, history[0].id)).toEqual([history[1]]);
    expect(await api.readComments(eventId, history[1].id)).toEqual([]);
    expect(await api.readComments(crypto.randomUUID(), history[0].id)).toEqual([]);
    expect((await db.pool.query("select user_id from comment order by id")).rows).toEqual([
      { user_id: "host" },
      { user_id: "b" },
    ]);
    await run("host", { type: "close" });
    expect(media.close).toHaveBeenCalledWith(eventId);
    const next = await state();
    expect(next).toMatchObject({ live: false, talks: [], lastTalkId: null, me: { isHost: true } });
    expect(next.eventId).not.toBe(eventId);
    expect((await db.pool.query("select * from comment")).rowCount).toBe(0);
    expect((await db.pool.query("select * from session")).rowCount).toBe(1);
    expect((await db.pool.query('select * from "user"')).rowCount).toBe(3);
    await expect(register("a", "前回のタブ")).rejects.toThrow();
    eventId = next.eventId;
    await run("host", { type: "open" });
    expect(await api.readComments(eventId)).toEqual([]);
  });
});
