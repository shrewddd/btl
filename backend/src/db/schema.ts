import { sql } from "drizzle-orm";
import { bigint, check, integer, pgTable, text } from "drizzle-orm/pg-core";

export const admins = pgTable(
  "admins",
  {
    telegramId: bigint("telegram_id", { mode: "number" }).primaryKey(),
  },
  (table) => [check("admin_user_id", sql`${table.telegramId} > 0`)],
);

export const sponsors = pgTable(
  "sponsors",
  {
    telegramId: bigint("telegram_id", { mode: "number" }).primaryKey(),
    handle: text("handle").notNull().unique(),
    spins: integer("spins").notNull(),
  },
  (table) => [
    check("sponsor_chat_id", sql`${table.telegramId} < 0`),
    check("sponsor_handle", sql`${table.handle} ~ '^[a-z0-9_]{1,32}$'`),
    check("positive_spins", sql`${table.spins} > 0`),
  ],
);
