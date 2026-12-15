import { eq } from "drizzle-orm";
import type { db } from "../../db";
import { admins } from "../../db/schema";

export function createAdminRepository(database: typeof db) {
  return {
    async hasAdmin(telegramId: number) {
      const [admin] = await database.select().from(admins).where(eq(admins.telegramId, telegramId));
      return !!admin;
    },
  };
}

export type AdminRepository = ReturnType<typeof createAdminRepository>;
