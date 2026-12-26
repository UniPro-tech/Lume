ALTER TABLE "venue" DROP CONSTRAINT "single_venue";--> statement-breakpoint
DROP INDEX "one_on_stage";--> statement-breakpoint
ALTER TABLE "venue" ALTER COLUMN "id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "venue" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (sequence name "venue_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 2 CACHE 1);--> statement-breakpoint
ALTER TABLE "venue" ADD CONSTRAINT "venue_event_id_unique" UNIQUE("event_id");--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "event_id" uuid;--> statement-breakpoint
ALTER TABLE "talk" ADD COLUMN "event_id" uuid;--> statement-breakpoint
UPDATE "comment" SET "event_id" = (SELECT "event_id" FROM "venue" WHERE "id" = 1);--> statement-breakpoint
UPDATE "talk" SET "event_id" = (SELECT "event_id" FROM "venue" WHERE "id" = 1);--> statement-breakpoint
ALTER TABLE "comment" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "talk" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "venue" ADD COLUMN "host_id" text;--> statement-breakpoint
ALTER TABLE "venue" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "venue" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "venue" ADD COLUMN "closed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_event_id_venue_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."venue"("event_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "talk" ADD CONSTRAINT "talk_event_id_venue_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."venue"("event_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue" ADD CONSTRAINT "venue_host_id_user_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_talks" ON "talk" USING btree ("event_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "one_live_event" ON "venue" USING btree ("live") WHERE "venue"."live";--> statement-breakpoint
CREATE INDEX "event_start" ON "venue" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_on_stage" ON "talk" USING btree ("event_id") WHERE "talk"."status" in ('called', 'presenting');--> statement-breakpoint
-- 終了時刻と次の開始時刻が一致する予約は許可する。
ALTER TABLE "venue" ADD CONSTRAINT "no_overlapping_events"
  EXCLUDE USING gist (tstzrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("starts_at" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "venue" ADD CONSTRAINT "valid_schedule" CHECK (("venue"."id" = 1 AND "venue"."host_id" IS NULL AND "venue"."starts_at" IS NULL AND "venue"."ends_at" IS NULL AND NOT "venue"."closed")
       OR ("venue"."id" <> 1 AND "venue"."host_id" IS NOT NULL AND "venue"."starts_at" IS NOT NULL AND "venue"."ends_at" IS NOT NULL
           AND "venue"."starts_at" < "venue"."ends_at" AND NOT ("venue"."closed" AND "venue"."live")));
