import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  notificationsApi,
  NotificationsResponse,
} from '../services/notifications-api';
import { queryKeys } from '@/lib/query-keys';

export function useNotifications(
  unreadOnly?: boolean,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: unreadOnly
      ? ([...queryKeys.notifications.all, { unreadOnly: true }] as const)
      : queryKeys.notifications.all,
    queryFn: () => notificationsApi.getNotifications(unreadOnly),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications.all });
      const previous = queryClient.getQueryData<NotificationsResponse>(
        queryKeys.notifications.all
      );

      if (previous) {
        const target = previous.data.find((n) => n.id === id);
        const wasUnread = Boolean(target && !target.read);

        queryClient.setQueryData<NotificationsResponse>(
          queryKeys.notifications.all,
          {
            ...previous,
            data: previous.data.map((n) =>
              n.id === id ? { ...n, read: true } : n
            ),
            unreadCount: wasUnread
              ? Math.max(0, previous.unreadCount - 1)
              : previous.unreadCount,
          }
        );
      }

      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.notifications.all,
          context.previous
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications.all });
      const previous = queryClient.getQueryData<NotificationsResponse>(
        queryKeys.notifications.all
      );

      if (previous) {
        queryClient.setQueryData<NotificationsResponse>(
          queryKeys.notifications.all,
          {
            ...previous,
            data: previous.data.map((n) => ({ ...n, read: true })),
            unreadCount: 0,
          }
        );
      }

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.notifications.all,
          context.previous
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

export function useTriggerInventoryScan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await Promise.all([
        notificationsApi.triggerLowStockScan(),
        notificationsApi.triggerExpiryScan(),
      ]);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}
