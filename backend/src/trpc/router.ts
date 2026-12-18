import { TRPCError } from "@trpc/server";
import { createAdminRouter } from "../features/admins/admin.trpc";
import type { AdminService } from "../features/admins/admin.type";
import { playerRouter } from "../features/players/player.trpc";
import { createSponsorRouter } from "../features/sponsors/sponsor.trpc";
import type { SponsorService } from "../features/sponsors/sponsor.type";
import { procedure, router } from "./init";
import { adminProcedure } from "./middleware";

export function createBotRouter(admins: AdminService, sponsors: SponsorService) {
  return router({
    admins: createAdminRouter(admins),
    sponsors: createSponsorRouter(sponsors, adminProcedure(admins)),
  });
}

export type AdminRouter = ReturnType<typeof createBotRouter>;

export function createAppRouter({ checkDatabase }: { checkDatabase: () => Promise<void> }) {
  return router({
    player: playerRouter,
    status: procedure.query(async () => {
      try {
        await checkDatabase();
        return { connected: true };
      } catch (cause) {
        throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Database unavailable", cause });
      }
    }),
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;
