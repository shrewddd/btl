import { initTRPC } from "@trpc/server";
import type { Player } from "../features/players/player.type";

export const { router, procedure } = initTRPC.context<{ player?: Player; isBot?: boolean }>().create();
