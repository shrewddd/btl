import type { AdminService } from "../admins/admin.type";
import { sponsorIdSchema, sponsorSchema } from "./sponsor.schema";
import type { Sponsor, SponsorRepository } from "./sponsor.type";

export function createSponsorService(repository: SponsorRepository, { adminOnly }: AdminService) {
  return {
    list: () => repository.list(),
    add: adminOnly(async (sponsor: Sponsor) => {
      const parsed = sponsorSchema.safeParse(sponsor);
      if (!parsed.success) return "invalid" as const;
      const { telegramId, handle, spins } = parsed.data;
      const normalized = handle.replace(/^@/, "").toLowerCase();
      return (await repository.add({ telegramId, handle: normalized, spins })) ?? ("duplicate" as const);
    }),
    remove: adminOnly(async (telegramId: number) => {
      if (!sponsorIdSchema.safeParse({ telegramId }).success) return "invalid" as const;
      return (await repository.remove(telegramId)) ?? ("missing" as const);
    }),
  };
}
