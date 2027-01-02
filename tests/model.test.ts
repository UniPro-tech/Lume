import { TrackSource } from "livekit-server-sdk";
import { describe, expect, it } from "vitest";
import { commentBody, operation, talkFields } from "../src/model";
import { permissions } from "../src/server/livekit";

describe("入力の検証", () => {
  const fields = { title: "LT", link: "", description: "" };
  it("イベント名は前後の空白を除き、1行で1〜80文字に制限する", () => {
    const rename = (name: string) =>
      operation.safeParse({ type: "rename", name });
    expect(rename("  冬のLTイベント　").data).toEqual({
      type: "rename",
      name: "冬のLTイベント",
    });
    expect(rename("あ".repeat(80)).success).toBe(true);
    for (const name of ["", "　 ", "冬の\nLTイベント", "あ".repeat(81)]) {
      expect(rename(name).success).toBe(false);
    }
  });
  it("空白のタイトルとコメントを拒否する", () => {
    expect(talkFields.safeParse({ ...fields, title: "　 " }).success).toBe(
      false,
    );
    expect(operation.safeParse({ type: "comment", body: "  " }).success).toBe(
      false,
    );
  });
  it("タイトルとコメントは1行に制限し、概要だけは改行を許可する", () => {
    for (const text of ["前\0後", "前\n後", "前\r後", "前\u2028後"]) {
      expect(talkFields.safeParse({ ...fields, title: text }).success).toBe(
        false,
      );
      expect(commentBody.safeParse(text).success).toBe(false);
    }
    expect(
      talkFields.safeParse({ ...fields, description: "前\0後" }).success,
    ).toBe(false);
    expect(
      talkFields.safeParse({ ...fields, description: "前\n後" }).success,
    ).toBe(true);
    expect(commentBody.parse(" いいね！ ")).toBe("いいね！");
    expect(commentBody.safeParse("あ".repeat(501)).success).toBe(false);
  });
  it("投稿者と司会権限を指定できない", () => {
    expect(
      operation.safeParse({ type: "comment", body: "hi", userId: "x" }).success,
    ).toBe(false);
    expect(
      operation.safeParse({ type: "comment", body: "hi", isHost: true })
        .success,
    ).toBe(false);
    expect(
      operation.safeParse({
        type: "register",
        fields: { ...fields, userId: "x" },
      }).success,
    ).toBe(false);
  });
  it("関連リンクは任意で HTTP(S) のみ", () => {
    for (const link of [
      "",
      "https://example.org/",
      "http://localhost:5173/x",
      "https://例.jp/資料",
    ]) {
      expect(talkFields.safeParse({ ...fields, link }).success).toBe(true);
    }
    for (const link of [
      "data:text/plain,foo",
      "javascript:alert(1)",
      "ftp://example.org",
      "//example.org",
      "http://",
      "http:///example.org",
      "https://user:pass@example.org/",
      "https://example.org@other.example/",
      "https://example.org\\path",
      "https://example.org/\0",
      "http://example.org/\nabc",
      "abc",
    ]) {
      expect(talkFields.safeParse({ ...fields, link }).success).toBe(false);
    }
  });
});

describe("配信権限", () => {
  const { MICROPHONE, SCREEN_SHARE } = TrackSource;
  it.each([
    { host: false, active: false, sources: [] },
    { host: true, active: false, sources: [MICROPHONE] },
    { host: false, active: true, sources: [MICROPHONE, SCREEN_SHARE] },
    { host: true, active: true, sources: [MICROPHONE, SCREEN_SHARE] },
  ])("司会 $host / 発表中 $active", ({ host, active, sources }) => {
    expect(permissions(host, active)).toEqual({
      canPublish: sources.length > 0,
      canPublishSources: sources,
      canSubscribe: true,
      canPublishData: true,
    });
  });
});
