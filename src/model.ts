import { z } from "zod";

export const DEFAULT_EVENT_NAME = "UniProject LTイベント";
export const HOST_ATTRIBUTE = "lume.host";
export const EVENT_NAME_LIMIT = 80;
export const TITLE_LIMIT = 120;
export const DESCRIPTION_LIMIT = 2000;
export const LINK_LIMIT = 2048;
export const COMMENT_LIMIT = 500;

function singleLine(label: string, limit: number) {
  return z
    .string()
    .trim()
    .min(1, `${label}を入力してください`)
    .max(limit, `${label}は${limit}文字以内で入力してください`)
    .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u, `${label}は1行で入力してください`);
}

export const eventName = singleLine("イベント名", EVENT_NAME_LIMIT);
export const commentBody = singleLine("コメント", COMMENT_LIMIT);
export const username = z
  .string()
  .trim()
  .regex(/^(?:@?[^@\s\p{Cc}]+)?$/u, "UniQUE のユーザー名を入力してください")
  .transform((value) => value.replace(/^@/, ""));

function isWebLink(value: string) {
  if (value === "") return true;
  if (!/^https?:\/\/[^/?#]/i.test(value) || /[\s\p{Cc}\\]/u.test(value))
    return false;
  const url = URL.parse(value);
  return url !== null && !url.username && !url.password;
}

export const talkFields = z.strictObject({
  title: singleLine("タイトル", TITLE_LIMIT),
  description: z
    .string()
    .trim()
    .max(
      DESCRIPTION_LIMIT,
      `概要は${DESCRIPTION_LIMIT}文字以内で入力してください`,
    )
    .refine(
      (value) => !value.includes("\0"),
      "概要に使用できない文字が含まれています",
    ),
  link: z
    .string()
    .trim()
    .max(LINK_LIMIT, `関連リンクは${LINK_LIMIT}文字以内で入力してください`)
    .refine(
      isWebLink,
      "関連リンクには認証情報を含まない HTTP または HTTPS の URL を入力してください",
    ),
});
export type TalkFields = z.infer<typeof talkFields>;

const id = z.uuid();
const dateTime = z.iso
  .datetime({
    local: true,
    precision: -1,
    error: "日時を分単位で入力してください",
  })
  .length(16, "日本時間で入力してください");

export const scheduleFields = z
  .strictObject({
    name: eventName,
    startsAt: dateTime,
    endsAt: dateTime,
    hostUser: username.optional(),
  })
  .refine(
    ({ startsAt, endsAt }) => startsAt < endsAt,
    "終了日時は開始日時より後にしてください",
  );

export const calendarInput = z.strictObject({ from: z.iso.date() });
export const scheduleCommand = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("create"), fields: scheduleFields }),
  z.strictObject({
    type: z.literal("update"),
    eventId: id,
    fields: scheduleFields,
  }),
  z.strictObject({ type: z.literal("delete"), eventId: id }),
]);
export type ScheduleCommand = z.infer<typeof scheduleCommand>;

export const operation = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("rename"), name: eventName }),
  z.strictObject({ type: z.literal("open") }),
  z.strictObject({ type: z.literal("close") }),
  z.strictObject({ type: z.literal("register"), fields: talkFields }),
  z.strictObject({ type: z.literal("edit"), id, fields: talkFields }),
  z.strictObject({ type: z.literal("cancel"), id }),
  z.strictObject({
    type: z.literal("move"),
    id,
    direction: z.enum(["up", "down"]),
  }),
  z.strictObject({ type: z.literal("call"), id }),
  z.strictObject({ type: z.literal("uncall"), id }),
  z.strictObject({ type: z.literal("start"), id }),
  z.strictObject({ type: z.literal("finish"), id }),
  z.strictObject({ type: z.literal("comment"), body: commentBody }),
  z.strictObject({ type: z.literal("sync") }),
]);
export type Operation = z.infer<typeof operation>;
export const eventInput = z.strictObject({ eventId: id.optional() });
export const eventStrictInput = z.strictObject({ eventId: id });
export const commentsInput = eventStrictInput.extend({
  afterId: z.int32().nonnegative().optional(),
});
export const commandInput = eventStrictInput.extend({ operation });
export type Command = z.infer<typeof commandInput>;

export function isPending(status: string) {
  return status === "waiting" || status === "called";
}
