import { and, eq, max, sql } from "drizzle-orm";
import { db } from "./db";
import { talks, venue } from "./schema";
import { closeLiveEvent, lockVenue, requireCondition } from "./venue";

// サーバーの運用者専用。ブラウザから実行できる操作には含めない。
export function emergencyClose(eventId: string) {
	return db.transaction(async (tx) => {
		const state = await lockVenue(tx, eventId);
		requireCondition(state.live, "開催中の大会を指定してください");
		await closeLiveEvent(tx, state);
	});
}

export function importLegacyTalks(eventId: string) {
	return db.transaction(async (tx) => {
		const target = await lockVenue(tx, eventId);
		requireCondition(!target.live, "開催前の大会を指定してください");
		const [legacy] = await tx
			.select()
			.from(venue)
			.where(eq(venue.id, 1))
			.for("update");
		requireCondition(legacy, "旧会場が見つかりません");
		const [last] = await tx
			.select({ position: max(talks.position) })
			.from(talks)
			.where(eq(talks.eventId, eventId));
		// 登録済みの枠に続けて、旧会場の待機中の枠だけを元の順で移す。
		const moved = await tx
			.update(talks)
			.set({
				eventId,
				position: sql`${talks.position} + ${last.position ?? 0}`,
			})
			.where(
				and(eq(talks.eventId, legacy.eventId), eq(talks.status, "waiting")),
			)
			.returning({ id: talks.id });
		return moved.length;
	});
}
