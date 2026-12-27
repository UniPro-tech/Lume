import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalDb = globalThis as typeof globalThis & { lumePool?: Pool };
if (!globalDb.lumePool) {
  globalDb.lumePool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
  });
  globalDb.lumePool.on("error", (error) => {
    console.error("PostgreSQL との接続が切れました", error.message);
  });
}
export const pool = globalDb.lumePool;
export const db = drizzle(pool);
