import { createIsAdminProcedure } from "../features/admins/admin.router";
import type { AdminService } from "../features/admins/admin.service";
import { createAdminSponsorRouter } from "../features/sponsors/sponsor.router";
import type { SponsorService } from "../features/sponsors/sponsor.service";
import { router } from "./init";
import { adminProcedure } from "./middleware";

export function createAdminRouter(admins: AdminService, sponsors: SponsorService) {
  return router({
    isAdmin: createIsAdminProcedure(admins),
    sponsors: createAdminSponsorRouter(sponsors, adminProcedure(admins)),
  });
}
