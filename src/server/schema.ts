import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { DEFAULT_EVENT_NAME } from "../model"

const time = (name: string) => timestamp(name, { withTimezone: true })
const dates = () => ({
  createdAt: time("created_at").defaultNow().notNull(),
  updatedAt: time("updated_at")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
})

// Better Auth の管理テーブル。
export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text(),
  // 旧バージョンのデータを保持する。司会の判定には venue.hostId のみを使う。
  isHost: boolean("is_host").default(false).notNull(),
  ...dates(),
})

const owner = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" })

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: owner(),
    expiresAt: time("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...dates(),
  },
  (t) => [index("session_user").on(t.userId)],
)

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: owner(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text(),
    password: text(),
    ...dates(),
  },
  (t) => [
    uniqueIndex("account_subject").on(t.providerId, t.accountId),
    index("account_user").on(t.userId),
  ],
)

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: time("expires_at").notNull(),
    ...dates(),
  },
  (t) => [index("verification_identifier").on(t.identifier)],
)

export const venue = pgTable(
  "venue",
  {
    // 既存の1行目は予定がないときの会場。予約した大会には個別の行を割り当てる。
    id: integer().primaryKey().generatedAlwaysAsIdentity({ startWith: 2 }),
    eventId: uuid("event_id").notNull().defaultRandom().unique(),
    eventName: text("event_name").notNull().default(DEFAULT_EVENT_NAME),
    hostId: text("host_id").references(() => user.id),
    startsAt: time("starts_at"),
    endsAt: time("ends_at"),
    closed: boolean().default(false).notNull(),
    live: boolean().default(false).notNull(),
    lastTalkId: uuid("last_talk_id"),
  },
  (t) => [
    // 時間帯の重複はマイグレーションの EXCLUDE 制約で防ぐ。
    check(
      "valid_schedule",
      sql`(${t.id} = 1 AND ${t.hostId} IS NULL AND ${t.startsAt} IS NULL AND ${t.endsAt} IS NULL AND NOT ${t.closed})
       OR (${t.id} <> 1 AND ${t.hostId} IS NOT NULL AND ${t.startsAt} IS NOT NULL AND ${t.endsAt} IS NOT NULL
           AND ${t.startsAt} < ${t.endsAt} AND NOT (${t.closed} AND ${t.live}))`,
    ),
    check("live_requires_schedule", sql`NOT ${t.live} OR ${t.hostId} IS NOT NULL`),
    uniqueIndex("one_live_event").on(t.live).where(sql`${t.live}`),
    index("event_start").on(t.startsAt),
  ],
)

const event = () =>
  uuid("event_id")
    .notNull()
    .references(() => venue.eventId, { onDelete: "cascade" })

export const talkStatus = pgEnum("talk_status", ["waiting", "called", "presenting", "done"])
export const talks = pgTable(
  "talk",
  {
    id: uuid().defaultRandom().primaryKey(),
    eventId: event(),
    userId: owner(),
    title: text().notNull(),
    description: text().notNull().default(""),
    link: text().notNull().default(""),
    position: integer().notNull(),
    status: talkStatus().notNull().default("waiting"),
  },
  (t) => [
    // 指名済み・発表中の枠を合わせて一つに制限する。
    uniqueIndex("one_on_stage").on(t.eventId).where(sql`${t.status} in ('called', 'presenting')`),
    index("event_talks").on(t.eventId, t.position),
  ],
)

export const comments = pgTable("comment", {
  id: serial().primaryKey(),
  eventId: event(),
  userId: owner(),
  author: text().notNull(),
  isHost: boolean("is_host").notNull(),
  body: text().notNull(),
  createdAt: time("created_at").defaultNow().notNull(),
})
