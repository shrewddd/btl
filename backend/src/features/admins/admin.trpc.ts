import { router } from "../../trpc/init";
import { actorProcedure } from "../../trpc/middleware";
import type { AdminService } from "./admin.type";

export function createAdminRouter(admins: AdminService) {
  return router({
    check: actorProcedure.query(({ input }) => admins.isAdmin(input.adminId)),
  });
}
