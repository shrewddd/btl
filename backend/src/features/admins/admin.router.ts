import { actorProcedure } from "../../trpc/middleware";
import type { AdminService } from "./admin.service";

export function createIsAdminProcedure(admins: AdminService) {
  return actorProcedure.query(({ input }) => admins.isAdmin(input.adminId));
}
