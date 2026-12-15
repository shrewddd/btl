import { eq } from "drizzle-orm";
import type { db } from "../../db";
import { sponsors } from "../../db/schema";
import type { Sponsor } from "./sponsor.schema";

export function createSponsorRepository(database: typeof db) {
  return {
    async list() {
      return database.select().from(sponsors).orderBy(sponsors.handle);
    },
    async add(sponsor: Sponsor) {
      const [added] = await database.insert(sponsors).values(sponsor).onConflictDoNothing().returning();
      return added;
    },
    async remove(telegramId: number) {
      const [removed] = await database.delete(sponsors).where(eq(sponsors.telegramId, telegramId)).returning();
      return removed;
    },
  };
}

export type SponsorRepository = ReturnType<typeof createSponsorRepository>;
