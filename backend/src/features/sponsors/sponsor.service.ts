import type { Sponsor, SponsorRepository } from "./sponsor.type";

export function createSponsorService(repository: SponsorRepository) {
  return {
    list: repository.list,
    async add({ telegramId, handle, spins }: Sponsor) {
      const normalized = handle.trim().replace(/^@/, "").toLowerCase();
      return (await repository.add({ telegramId, handle: normalized, spins })) ?? "duplicate";
    },
    async remove(telegramId: number) {
      return (await repository.remove(telegramId)) ?? "missing";
    },
  };
}
