import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

let db;

export function getDb() {
  if (!db) {
    const { DATABASE_URL } = process.env;
    if (!DATABASE_URL?.trim()) throw new Error("Missing DATABASE_URL");
    const pool = new pg.Pool({
      connectionString: DATABASE_URL,
      max: 8,
      connectionTimeoutMillis: 5000,
      // Default 10s idle timeout forces a fresh cross-region TLS connection
      // on most joins; keep pooled connections open.
      idleTimeoutMillis: 0,
    });
    pool.on("error", () => console.error("Idle database connection failed"));
    if (process.env.VERCEL) attachDatabasePool(pool);
    db = drizzle(pool);
  }
  return db;
}
