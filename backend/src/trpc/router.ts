import { TRPCError } from "@trpc/server";
import { createAdminRouter } from "../features/admins/admin.trpc";
import type { AdminService } from "../features/admins/admin.type";
import { playerRouter } from "../features/players/player.trpc";
import { createSponsorRouter } from "../features/sponsors/sponsor.trpc";
import type { SponsorService } from "../features/sponsors/sponsor.type";
import { procedure, router } from "./init";

export function createAppRouter({
  admins,
  sponsors,
  checkDatabase,
}: {
  admins: AdminService;
  sponsors: SponsorService;
  checkDatabase: () => Promise<void>;
}) {
  return router({
    player: playerRouter,
    admins: createAdminRouter(admins),
    sponsors: createSponsorRouter(sponsors),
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
