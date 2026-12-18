import { TRPCError } from "@trpc/server";
import { createAdminRouter } from "../features/admins/admin.trpc";
import type { AdminService } from "../features/admins/admin.type";
import { createGameRouter } from "../features/game/game.trpc";
import type { GameService } from "../features/game/game.type";
import { createSponsorRouter } from "../features/sponsors/sponsor.trpc";
import type { SponsorService } from "../features/sponsors/sponsor.type";
import { userRouter } from "../features/users/user.trpc";
import { procedure, router } from "./init";

export function createAppRouter({
  game,
  admins,
  sponsors,
  checkDatabase,
}: {
  game: GameService;
  admins: AdminService;
  sponsors: SponsorService;
  checkDatabase: () => Promise<void>;
}) {
  return router({
    game: createGameRouter(game),
    user: userRouter,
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
