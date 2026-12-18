import { db } from "./db";
import { createAdminRepository } from "./features/admins/admin.repository";
import { createAdminService } from "./features/admins/admin.service";
import { createGameService } from "./features/game/game.service";
import { createSponsorRepository } from "./features/sponsors/sponsor.repository";
import { createSponsorService } from "./features/sponsors/sponsor.service";

export const gameService = createGameService();
export const adminService = createAdminService(createAdminRepository(db));
export const sponsorService = createSponsorService(createSponsorRepository(db), adminService);
