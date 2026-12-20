import "server-only";
import { drizzle } from "drizzle-orm/neon-http";

let db;

export function getDb() {
  const { DATABASE_URL } = process.env;
  if (!DATABASE_URL?.trim()) {
    throw new Error("Neon requires DATABASE_URL. Set it in .env.local or the server environment.");
  }

  db ??= drizzle(DATABASE_URL);
  return db;
}
