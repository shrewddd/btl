export type User = {
  telegramId: number;
  username?: string;
  profile: { displayName: string; photoUrl?: string };
};
