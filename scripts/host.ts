import { eq } from "drizzle-orm"
import { db, pool } from "../src/server/db"
import { user, venue } from "../src/server/schema"
import { currentOrUpcoming } from "../src/server/venue"

const [action] = process.argv.slice(2)
try {
  if (action === "list") {
    console.table(
      await db
        .select({ event: venue.eventName, startsAt: venue.startsAt, host: user.name, id: user.id })
        .from(venue)
        .innerJoin(user, eq(user.id, venue.hostId))
        .where(currentOrUpcoming)
        .orderBy(venue.startsAt),
    )
  } else {
    console.error(
      "司会はカレンダーで大会を設定した人です。大会ごとの司会はカレンダーで確認できます。",
    )
    process.exitCode = 1
  }
} finally {
  await pool.end()
}
