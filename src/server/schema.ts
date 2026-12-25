import { sql } from "drizzle-orm";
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
} from "drizzle-orm/pg-core";
import { DEFAULT_EVENT_NAME } from "../model";

const time = (name: string) => timestamp(name, { withTimezone: true });
const dates = () => ({
  createdAt: time("created_at").defaultNow().notNull(),
  updatedAt: time("updated_at")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

// Better Auth の管理テーブル。司会フラグは認証 API から書き込めない。
export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text(),
  isHost: boolean("is_host").default(false).notNull(),
  ...dates(),
});

const owner = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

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
);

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
);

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
);

export const venue = pgTable(
  "venue",
  {
    id: integer().primaryKey().default(1),
    eventId: uuid("event_id").notNull().defaultRandom(),
    eventName: text("event_name").notNull().default(DEFAULT_EVENT_NAME),
    live: boolean().default(false).notNull(),
    lastTalkId: uuid("last_talk_id"),
  },
  (t) => [check("single_venue", sql`${t.id} = 1`)],
);

export const talkStatus = pgEnum("talk_status", ["waiting", "called", "presenting", "done"]);
export const talks = pgTable(
  "talk",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: owner(),
    title: text().notNull(),
    description: text().notNull().default(""),
    link: text().notNull().default(""),
    position: integer().notNull(),
    status: talkStatus().notNull().default("waiting"),
  },
  (t) => [
    // 指名済み・発表中の枠を合わせて一つに制限する。
    uniqueIndex("one_on_stage").on(sql`(1)`).where(sql`${t.status} in ('called', 'presenting')`),
  ],
);

export const comments = pgTable("comment", {
  id: serial().primaryKey(),
  userId: owner(),
  author: text().notNull(),
  isHost: boolean("is_host").notNull(),
  body: text().notNull(),
  createdAt: time("created_at").defaultNow().notNull(),
});
