import { router } from "../../trpc/init";
import { botProcedure } from "../../trpc/middleware";
import type { AdminService } from "./admin.type";

export function createAdminRouter(admins: AdminService) {
  return router({
    check: botProcedure.query(({ input }) => admins.isAdmin(input.adminId)),
  });
}
