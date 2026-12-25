import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { queryClient, trpc, trpcClient } from "@/lib/trpc";

const historyLimit = 10;

export function useMessages(playerId: string, latestMessageId: number, open: boolean) {
  const queryKey = trpc.game.messages.queryKey({ playerId });
  const { data, refetch, isError, isFetching } = useQuery({
    queryKey,
    queryFn: async ({ client, signal }) => {
      const previous = client.getQueryData(queryKey) ?? [];
      const next = await trpcClient.game.messages.query({ playerId, after: previous.at(-1)?.id }, { signal });
      return [...previous, ...next].slice(-historyLimit);
    },
    initialData: [],
    enabled: false,
    retry: false,
    gcTime: 0,
  });
  // Only reads move the cursor. A sent message can arrive ahead of one we haven't read yet.
  const cursor = data.at(-1)?.id ?? 0;
  const behind = latestMessageId > cursor;

  useEffect(() => {
    if (!open) void queryClient.cancelQueries({ queryKey: trpc.game.messages.queryKey({ playerId }) });
  }, [open, playerId]);

  useEffect(() => {
    if (open && latestMessageId > cursor) void refetch({ cancelRefetch: false });
  }, [open, latestMessageId, cursor, refetch]);

  return { messages: data, behind, refetch, isError, isFetching };
}
