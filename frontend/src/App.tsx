import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { telegram } from "./lib/telegram";
import { trpc } from "./lib/trpc";
import { m } from "./paraglide/messages.js";
import { getLocale, isLocale, setLocale } from "./paraglide/runtime.js";

export function App() {
  const status = useQuery(trpc.status.queryOptions(undefined, { retry: false }));

  useEffect(() => {
    telegram?.ready();
  }, []);

  return (
    <main className="flex flex-col items-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">BTL</h1>
      <p role="status">{status.isPending ? m.connecting() : status.isError ? m.unavailable() : m.connected()}</p>
      {status.isError && (
        <button type="button" className="underline" onClick={() => status.refetch()}>
          {m.retry()}
        </button>
      )}
      <select
        aria-label={m.language()}
        className="rounded border p-2"
        value={getLocale()}
        onChange={(event) => {
          const locale = event.target.value;
          if (isLocale(locale)) setLocale(locale);
        }}
      >
        <option value="uk" lang="uk">
          Українська
        </option>
        <option value="en" lang="en">
          English
        </option>
        <option value="ru" lang="ru">
          Русский
        </option>
      </select>
    </main>
  );
}
