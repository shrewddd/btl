export const spinLimit = 10;
const minute = 60_000;

export function spinStatus(balance: number, nextSpinAt: number, now: number) {
  if (balance >= spinLimit) return { count: balance, seconds: 0 };

  const added = Math.max(0, 1 + Math.floor((now - nextSpinAt) / minute));
  const count = Math.min(balance + added, spinLimit);
  const seconds = count === spinLimit ? 0 : Math.ceil((nextSpinAt + added * minute - now) / 1000);

  return { count, seconds };
}
