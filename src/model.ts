import { z } from "zod"

export const DEFAULT_EVENT_NAME = "UniProject LT大会"
export const EVENT_NAME_LIMIT = 80
export const eventName = z
  .string()
  .trim()
  .min(1, "大会名を入力してください")
  .max(EVENT_NAME_LIMIT, `大会名は${EVENT_NAME_LIMIT}文字以内で入力してください`)
  .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u, "大会名は1行で入力してください")

export const talkFields = z.strictObject({
  title: z.string().trim().min(1, "タイトルを入力してください").max(120),
  description: z.string().trim().max(2000),
  link: z.union(
    [
      z.literal(""),
      z
        .url({ protocol: /^https?$/i })
        .max(2048)
        .refine((value) => /^https?:\/\//i.test(value)),
    ],
    { error: "関連リンクは http:// または https:// で始まるURLにしてください" },
  ),
})
export type TalkFields = z.infer<typeof talkFields>

const id = z.uuid()
export const operation = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("rename"), name: eventName }),
  z.strictObject({ type: z.literal("open") }),
  z.strictObject({ type: z.literal("close") }),
  z.strictObject({ type: z.literal("register"), fields: talkFields }),
  z.strictObject({ type: z.literal("edit"), id, fields: talkFields }),
  z.strictObject({ type: z.literal("cancel"), id }),
  z.strictObject({ type: z.literal("move"), id, direction: z.enum(["up", "down"]) }),
  z.strictObject({ type: z.literal("call"), id }),
  z.strictObject({ type: z.literal("uncall"), id }),
  z.strictObject({ type: z.literal("start"), id }),
  z.strictObject({ type: z.literal("finish"), id }),
  z.strictObject({ type: z.literal("comment"), body: z.string().trim().min(1).max(500) }),
  z.strictObject({ type: z.literal("sync") }),
])
export type Operation = z.infer<typeof operation>
export const eventInput = z.strictObject({ eventId: id })
export const ticketInput = eventInput.extend({ viewOnly: z.boolean().optional() })
export const commandInput = eventInput.extend({ operation })
export type Command = z.infer<typeof commandInput>

export function isPending(status: string) {
  return status === "waiting" || status === "called"
}
