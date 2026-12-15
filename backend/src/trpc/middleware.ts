import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { AdminService } from "../features/admins/admin.service";
import { procedure } from "./init";

export const actorProcedure = procedure.input(z.object({ adminId: z.int().positive() }));

export function adminProcedure(admins: AdminService) {
  return actorProcedure.use(async ({ input, next }) => {
    if (!(await admins.isAdmin(input.adminId))) throw new TRPCError({ code: "FORBIDDEN" });
    return next();
  });
}
