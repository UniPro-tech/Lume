import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { Client, Pool } from "pg"

// 開発用の会場にテストデータが混ざらないよう、テストごとに別の DB を作る。
export async function temporaryDatabase() {
  if (!process.env.DATABASE_URL)
    throw new Error("テスト用 PostgreSQL に接続できる DATABASE_URL が必要です")
  const url = new URL(process.env.DATABASE_URL)
  const admin = new Client({ connectionString: url.href })
  const name = `lume_test_${randomUUID().replaceAll("-", "")}`
  await admin.connect()
  await admin.query(`create database "${name}"`)
  url.pathname = `/${name}`
  const pool = new Pool({ connectionString: url.href })
  async function close() {
    await pool.end()
    await admin.query(`drop database "${name}" with (force)`)
    await admin.end()
  }
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" })
    return { pool, url: url.href, close }
  } catch (error) {
    await close()
    throw error
  }
}
