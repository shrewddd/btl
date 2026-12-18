import { z } from "zod";

export const env = z
  .object({
    ADMIN_API_SECRET: z.string().trim().optional(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    TELEGRAM_BOT_ID: z
      .string()
      .regex(/^[1-9]\d*$/)
      .optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  })
  .parse(process.env);
