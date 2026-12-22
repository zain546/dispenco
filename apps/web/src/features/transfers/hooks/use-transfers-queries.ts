'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  transfersApi,
  type CreateTransferPayload,
  type DispatchTransferPayload,
  type QueryTransfersParams,
  type ReceiveTransferPayload,
  type StockTransfer,
} from '../services/transfers-api';

export function useTransfers(
  storeId?: string,
  options?: {
    enabled?: boolean;
    params?: Omit<QueryTransfersParams, 'storeId'>;
  },
) {
  return useQuery<StockTransfer[]>({
    queryKey: queryKeys.transfers.list(storeId, options?.params as Record<string, unknown>),
    queryFn: async () => {
      const res = await transfersApi.getTransfers({
        storeId,
        ...(options?.params ?? {}),
      });
      return res.success ? (res.data ?? []) : [];
    },
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useRequestTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateTransferPayload) =>
      transfersApi.createTransferRequest(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.transfers.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
      ]);
    },
  });
}

export function useDispatchTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DispatchTransferPayload }) =>
      transfersApi.dispatchTransfer(id, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.transfers.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
      ]);
    },
  });
}

export function useReceiveTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ReceiveTransferPayload }) =>
      transfersApi.receiveTransfer(id, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.transfers.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
      ]);
    },
  });
}

export function useCancelTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      transfersApi.cancelTransfer(id, reason),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.transfers.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
      ]);
    },
  });
}
