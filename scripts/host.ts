import { eq } from "drizzle-orm"
import { eventInput } from "../src/model"
import { db, pool } from "../src/server/db"
import { emergencyClose, importLegacyTalks } from "../src/server/maintenance"
import { user, venue } from "../src/server/schema"
import { currentOrUpcoming, VenueError } from "../src/server/venue"

const [action, eventId, confirm, ...extra] = process.argv.slice(2)
try {
  if (action === "list") {
    console.table(
      await db
        .select({
          eventId: venue.eventId,
          event: venue.eventName,
          startsAt: venue.startsAt,
          live: venue.live,
          host: user.name,
          id: user.id,
        })
        .from(venue)
        .innerJoin(user, eq(user.id, venue.hostId))
        .where(currentOrUpcoming)
        .orderBy(venue.startsAt),
    )
  } else if (
    (action === "close" || action === "import-talks") &&
    eventInput.safeParse({ eventId }).success &&
    confirm === "--confirm" &&
    extra.length === 0
  ) {
    if (action === "close") {
      await emergencyClose(eventId)
      console.log("大会を終了しました。")
    } else {
      const count = await importLegacyTalks(eventId)
      console.log(`旧会場から登壇登録を ${count} 件移しました。`)
    }
  } else {
    throw new VenueError(
      "使い方: pnpm host list | close <大会ID> --confirm | import-talks <大会ID> --confirm",
    )
  }
} catch (error) {
  console.error(error instanceof VenueError ? error.message : "大会の操作に失敗しました。")
  process.exitCode = 1
} finally {
  await pool.end()
}
