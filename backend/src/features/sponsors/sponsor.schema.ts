import { z } from "zod";

export const sponsorIdSchema = z.object({ telegramId: z.int().negative() });
export const sponsorSchema = sponsorIdSchema.extend({
  handle: z
    .string()
    .trim()
    .regex(/^@?[A-Za-z0-9_]{1,32}$/),
  spins: z.int32().positive(),
});

export type Sponsor = z.infer<typeof sponsorSchema>;
