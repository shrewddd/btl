import type { AppRouter } from "@btl/backend/router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink, routerType } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { telegramAuthHeaders } from "./telegram";

export const queryClient = new QueryClient();

export const trpcClient = createTRPCClient({
  router: routerType<AppRouter>(),
  links: [
    httpBatchLink({
      url: "/api/trpc",
      headers: telegramAuthHeaders,
    }),
  ],
});

export const trpc = createTRPCOptionsProxy({ client: trpcClient, queryClient });
