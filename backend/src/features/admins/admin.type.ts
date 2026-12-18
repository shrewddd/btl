import type { createAdminService } from "./admin.service";

export type AdminRepository = {
  hasAdmin(telegramId: number): Promise<boolean>;
};

export type AdminService = ReturnType<typeof createAdminService>;
