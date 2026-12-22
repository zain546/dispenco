import { useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  notificationsApi,
  NotificationsResponse,
} from '../services/notifications-api';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/context/auth-context';
import { sessionAuthorityKey } from '@/lib/auth-policy';

export function useNotifications(
  unreadOnly?: boolean,
  options?: { enabled?: boolean },
) {
  const { user, isLoading: authLoading } = useAuth();
  const authorityKey = sessionAuthorityKey(user);

  return useQuery({
    queryKey: queryKeys.notifications.list(authorityKey, unreadOnly),
    queryFn: () => notificationsApi.getNotifications(unreadOnly),
    enabled: !authLoading && Boolean(authorityKey) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const authorityKey = sessionAuthorityKey(user);
  const authorityRef = useRef(authorityKey);
  authorityRef.current = authorityKey;

  return useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onMutate: async (id) => {
      const capturedAuthority = authorityRef.current;
      const targetKey = queryKeys.notifications.list(capturedAuthority, false);
      await queryClient.cancelQueries({ queryKey: targetKey });

      const current = queryClient.getQueryData<NotificationsResponse>(targetKey);
      const target = current?.data.find((n) => n.id === id);
      const wasUnread = Boolean(target && !target.read);

      if (current && wasUnread) {
        const nextData = current.data.map((n) =>
          n.id === id ? { ...n, read: true } : n,
        );
        queryClient.setQueryData<NotificationsResponse>(targetKey, {
          ...current,
          data: nextData,
          unreadCount: nextData.filter((n) => !n.read).length,
        });
      }

      return { capturedAuthority, targetKey, wasUnread };
    },
    onError: (_err, id, context) => {
      if (
        !context ||
        !context.wasUnread ||
        !context.capturedAuthority ||
        authorityRef.current !== context.capturedAuthority
      ) {
        return;
      }

      // Targeted rollback: reverse only this mutation's optimistic change, preserving concurrent updates
      queryClient.setQueryData<NotificationsResponse>(context.targetKey, (current) => {
        if (!current) return current;
        const nextData = current.data.map((n) =>
          n.id === id ? { ...n, read: false } : n,
        );
        return {
          ...current,
          data: nextData,
          unreadCount: nextData.filter((n) => !n.read).length,
        };
      });
    },
    onSettled: (_data, _err, _id, context) => {
      if (
        context?.capturedAuthority &&
        authorityRef.current === context.capturedAuthority
      ) {
        void queryClient.invalidateQueries({ queryKey: context.targetKey });
      }
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const authorityKey = sessionAuthorityKey(user);
  const authorityRef = useRef(authorityKey);
  authorityRef.current = authorityKey;

  return useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onMutate: async () => {
      const capturedAuthority = authorityRef.current;
      const targetKey = queryKeys.notifications.list(capturedAuthority, false);
      await queryClient.cancelQueries({ queryKey: targetKey });

      const current = queryClient.getQueryData<NotificationsResponse>(targetKey);
      const unreadIds = current
        ? current.data.filter((n) => !n.read).map((n) => n.id)
        : [];

      if (current && unreadIds.length > 0) {
        queryClient.setQueryData<NotificationsResponse>(targetKey, {
          ...current,
          data: current.data.map((n) => ({ ...n, read: true })),
          unreadCount: 0,
        });
      }

      return { capturedAuthority, targetKey, unreadIds };
    },
    onError: (_err, _vars, context) => {
      if (
        !context ||
        context.unreadIds.length === 0 ||
        !context.capturedAuthority ||
        authorityRef.current !== context.capturedAuthority
      ) {
        return;
      }

      // Targeted rollback: restore unread flag only for the IDs this mutation marked read
      const unreadSet = new Set(context.unreadIds);
      queryClient.setQueryData<NotificationsResponse>(context.targetKey, (current) => {
        if (!current) return current;
        const nextData = current.data.map((n) =>
          unreadSet.has(n.id) ? { ...n, read: false } : n,
        );
        return {
          ...current,
          data: nextData,
          unreadCount: nextData.filter((n) => !n.read).length,
        };
      });
    },
    onSettled: (_data, _err, _vars, context) => {
      if (
        context?.capturedAuthority &&
        authorityRef.current === context.capturedAuthority
      ) {
        void queryClient.invalidateQueries({ queryKey: context.targetKey });
      }
    },
  });
}

export function useTriggerInventoryScan() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const authorityKey = sessionAuthorityKey(user);
  const authorityRef = useRef(authorityKey);
  authorityRef.current = authorityKey;

  return useMutation({
    mutationFn: async () => {
      await Promise.all([
        notificationsApi.triggerLowStockScan(),
        notificationsApi.triggerExpiryScan(),
      ]);
    },
    onSuccess: () => {
      const capturedAuthority = authorityRef.current;
      if (!capturedAuthority) return;
      const targetKey = queryKeys.notifications.list(capturedAuthority, false);
      void queryClient.invalidateQueries({ queryKey: targetKey });
      // Scan endpoints enqueue async worker jobs; run a delayed follow-up refresh so newly created alerts appear promptly
      setTimeout(() => {
        if (authorityRef.current === capturedAuthority) {
          void queryClient.invalidateQueries({ queryKey: targetKey });
        }
      }, 1500);
    },
  });
}
