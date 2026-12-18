import { expect, mock, test } from "bun:test";
import { createAdminService } from "../admins/admin.service";
import { createSponsorService } from "./sponsor.service";
import type { Sponsor } from "./sponsor.type";

const sponsor = { telegramId: -123, handle: "example", spins: 5 };

function setup() {
  const hasAdmin = mock(async (id: number) => id === 42);
  const repository = {
    list: mock(async () => [sponsor]),
    add: mock(async (value: Sponsor) => value),
    remove: mock(async () => sponsor),
  };
  const sponsors = createSponsorService(repository, createAdminService({ hasAdmin }));
  return { sponsors, repository, hasAdmin };
}

test("the public list returns complete sponsors without an admin lookup", async () => {
  const { sponsors, hasAdmin } = setup();
  expect(await sponsors.list()).toStrictEqual([sponsor]);
  expect(hasAdmin).not.toHaveBeenCalled();
});

test("direct sponsor management calls recheck admin access on every operation", async () => {
  const { sponsors, repository, hasAdmin } = setup();
  expect(await sponsors.add(42, sponsor)).toEqual(sponsor);
  hasAdmin.mockResolvedValue(false);
  expect(await sponsors.add(42, sponsor)).toBe("forbidden");
  expect(await sponsors.remove(42, sponsor.telegramId)).toBe("forbidden");
  expect(repository.add).toHaveBeenCalledTimes(1);
  expect(repository.remove).not.toHaveBeenCalled();
});

test("direct sponsor calls validate and normalize before writing", async () => {
  const { sponsors, repository } = setup();
  expect(await sponsors.add(42, { ...sponsor, spins: 0 })).toBe("invalid");
  expect(await sponsors.remove(42, 123)).toBe("invalid");
  expect(repository.add).not.toHaveBeenCalled();
  expect(repository.remove).not.toHaveBeenCalled();
  expect(await sponsors.add(42, { ...sponsor, handle: " @Example " })).toEqual(sponsor);
});
