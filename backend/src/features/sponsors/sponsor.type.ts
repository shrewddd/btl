import type { z } from "zod";
import type { sponsorSchema } from "./sponsor.schema";
import type { createSponsorService } from "./sponsor.service";

export type Sponsor = z.infer<typeof sponsorSchema>;

export type SponsorRepository = {
  list(): Promise<Sponsor[]>;
  add(sponsor: Sponsor): Promise<Sponsor | undefined>;
  remove(telegramId: number): Promise<Sponsor | undefined>;
};

export type SponsorService = ReturnType<typeof createSponsorService>;
