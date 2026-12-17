import { initTRPC } from "@trpc/server";
import type { Player } from "../features/players/player.auth";

export const { router, procedure } = initTRPC.context<{ player?: Player }>().create();
