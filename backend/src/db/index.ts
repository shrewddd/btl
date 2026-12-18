import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";

const client = postgres(env.DATABASE_URL, { connect_timeout: 5 });

export const db = drizzle(client);

export async function checkDatabase() {
  await db.execute(sql`select 1`);
}
