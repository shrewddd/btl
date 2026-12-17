import { createPublicKey, verify } from "node:crypto";
import { z } from "zod";

// https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
const telegramKey = createPublicKey({
  format: "jwk",
  key: {
    kty: "OKP",
    crv: "Ed25519",
    x: Buffer.from("e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d", "hex").toString("base64url"),
  },
});

const lifetimeSeconds = 60 * 60;
const telegramUser = z.object({
  id: z.int().positive(),
  first_name: z.string().min(1),
  username: z.string().optional(),
  photo_url: z.url({ protocol: /^https$/ }).optional(),
});

export type Player = {
  telegramId: number;
  username?: string;
  profile: { displayName: string; photoUrl?: string };
};

export function createPlayerAuth(botId: string | undefined, publicKey = telegramKey) {
  return function authenticate(authorization?: string, now = Date.now()): Player | undefined {
    if (!botId || !authorization || !/^tma /i.test(authorization)) return;
    const fields = new URLSearchParams(authorization.slice(4));
    const signature = fields.get("signature");
    if (!signature || !/^[\w-]{86}(==)?$/.test(signature)) return;

    // Reject ambiguous fields before building Telegram's newline-delimited signed message.
    const seen = new Set<string>();
    for (const [key, value] of fields) {
      if (seen.has(key) || !/^\w+$/.test(key) || /[\r\n]/.test(value)) return;
      seen.add(key);
    }
    fields.delete("hash");
    fields.delete("signature");
    fields.sort();
    const lines = Array.from(fields, ([key, value]) => `${key}=${value}`);
    const message = Buffer.from(`${botId}:WebAppData\n${lines.join("\n")}`);
    if (!verify(null, message, publicKey, Buffer.from(signature, "base64url"))) return;

    const date = fields.get("auth_date");
    if (!date || !/^\d+$/.test(date)) return;
    const age = Math.floor(now / 1000) - Number(date);
    if (age < 0 || age >= lifetimeSeconds) return;

    const user = fields.get("user");
    if (!user) return;
    let data: unknown;
    try {
      data = JSON.parse(user);
    } catch {
      return;
    }
    const result = telegramUser.safeParse(data);
    if (!result.success) return;

    const { id, username, first_name, photo_url } = result.data;
    return {
      telegramId: id,
      username,
      profile: { displayName: first_name, photoUrl: photo_url },
    };
  };
}
