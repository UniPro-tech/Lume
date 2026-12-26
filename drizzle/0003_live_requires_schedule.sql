-- 旧会場の開催中フラグが残っていると、司会がいないまま次の開会を妨げる。
-- 登壇登録やコメント、カレンダーで設定した大会はそのまま残す。
UPDATE "venue" SET "live" = false, "last_talk_id" = NULL
WHERE "host_id" IS NULL AND "live";--> statement-breakpoint
ALTER TABLE "venue" ADD CONSTRAINT "live_requires_schedule" CHECK (NOT "venue"."live" OR "venue"."host_id" IS NOT NULL);
