import type { AdminRepository } from "./admin.repository";

const permanentAdmins = new Set([693817791]);

export function createAdminService(repository: AdminRepository) {
  return {
    async isAdmin(telegramId: number) {
      return permanentAdmins.has(telegramId) || repository.hasAdmin(telegramId);
    },
  };
}

export type AdminService = ReturnType<typeof createAdminService>;
