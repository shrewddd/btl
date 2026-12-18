import { initTRPC } from "@trpc/server";
import type { User } from "../features/users/user.type";

export const { router, procedure } = initTRPC.context<{ user?: User; isBot?: boolean }>().create();
