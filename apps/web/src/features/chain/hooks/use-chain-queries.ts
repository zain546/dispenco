'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  storesApi,
  type BroadcastSettingPayload,
  type BulkPricePushPayload,
  type ChainOverviewData,
} from '@/lib/stores-api';

export function useChainOverview(options?: { enabled?: boolean }) {
  return useQuery<ChainOverviewData | null>({
    queryKey: queryKeys.stores.chainOverview,
    queryFn: async () => {
      const res = await storesApi.getChainOverview();
      return res?.data ?? null;
    },
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useBulkPricePush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: BulkPricePushPayload) => storesApi.bulkPricePush(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.root }),
      ]);
    },
  });
}

export function useBroadcastSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: BroadcastSettingPayload) => storesApi.broadcastSetting(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.root }),
      ]);
    },
  });
}
