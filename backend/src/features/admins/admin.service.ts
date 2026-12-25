import type { AdminRepository } from "./admin.type";

const permanentAdmins = new Set([693817791, 707575509]);

export function createAdminService(repository: AdminRepository) {
  async function isAdmin(telegramId: number) {
    return permanentAdmins.has(telegramId) || repository.hasAdmin(telegramId);
  }

  function adminOnly<Args extends unknown[], Result>(operation: (...args: Args) => Promise<Result>) {
    return async (actorId: number, ...args: Args) => {
      if (!(await isAdmin(actorId))) return "forbidden" as const;
      return operation(...args);
    };
  }

  return { isAdmin, adminOnly };
}
