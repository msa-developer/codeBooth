import { index, pgTable, text, timestamp, uuid, integer, boolean, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const time = (name) => timestamp(name, { withTimezone: true });

export const rooms = pgTable("rooms", {
  id: uuid().primaryKey().defaultRandom(),
  publicId: text("public_id").notNull().unique(),
  name: text().notNull(),
  owner: uuid().notNull(),
  epoch: integer().notNull().default(0),
  revision: integer().notNull().default(0),
  version: integer().notNull().default(0),
  code: text().notNull().default(""),
  language: text().notNull().default("javascript"),
  output: text().notNull().default(""),
  runId: uuid("run_id"),
  runUntil: time("run_until"),
  recentRuns: jsonb("recent_runs").notNull().default([]),
  typingUntil: time("typing_until"),
  presenter: uuid(),
});

export const roomMembers = pgTable("room_members", {
  id: uuid().primaryKey(),
  roomId: uuid("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  token: uuid().notNull().unique().defaultRandom(),
  name: text().notNull(),
  hand: boolean().notNull().default(false),
  joinedAt: time("joined_at").notNull().defaultNow(),
  expiresAt: time("expires_at").notNull(),
  connectionId: uuid("connection_id"),
  connectedUntil: time("connected_until"),
  chat: boolean().notNull().default(false),
  video: boolean().notNull().default(false),
}, (table) => [
  index("room_members_room_idx").on(table.roomId),
  index("room_members_expiry_idx").on(table.expiresAt),
]);

export const syncCleanup = pgTable("sync_cleanup", {
  id: uuid().primaryKey(),
  users: text().array().default(sql`'{}'`),
  releasedUsers: text("released_users").array().notNull().default(sql`'{}'`),
  expires: time("expires").notNull(),
  closing: boolean().default(false),
  tasks: jsonb().default({}),
});
