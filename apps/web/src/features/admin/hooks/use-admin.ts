'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { queryKeys } from '@/lib/query-keys';
import { getErrorMessage } from '@/lib/errors';
import {
  adminApi,
  type ExtendTrialPayload,
  type ListAuditLogsParams,
  type ListInvoicesParams,
  type ListTenantsParams,
  type ListUsersParams,
  type ListWebhooksParams,
  type RenewSubscriptionPayload,
  type UpdateSubscriptionStatusPayload,
  type UpdateUserStatusPayload,
} from '../services/admin-api';

export function useAdminOverview() {
  return useQuery({
    queryKey: queryKeys.admin.overview,
    queryFn: () => adminApi.getOverview(),
    staleTime: 30_000,
  });
}

export function useAdminTenants(params?: ListTenantsParams) {
  return useQuery({
    queryKey: queryKeys.admin.tenants(params as Record<string, unknown>),
    queryFn: () => adminApi.listTenants(params),
    staleTime: 20_000,
  });
}

export function useAdminTenantDetail(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.admin.tenantDetail(tenantId),
    queryFn: () => adminApi.getTenantDetail(tenantId),
    enabled: Boolean(tenantId),
    staleTime: 15_000,
  });
}

export function useAdminUsers(params?: ListUsersParams) {
  return useQuery({
    queryKey: queryKeys.admin.users(params as Record<string, unknown>),
    queryFn: () => adminApi.listUsers(params),
    staleTime: 20_000,
  });
}

export function useAdminInvoices(params?: ListInvoicesParams) {
  return useQuery({
    queryKey: queryKeys.admin.invoices(params as Record<string, unknown>),
    queryFn: () => adminApi.listInvoices(params),
    staleTime: 20_000,
  });
}

export function useAdminWebhooks(params?: ListWebhooksParams) {
  return useQuery({
    queryKey: queryKeys.admin.webhooks(params as Record<string, unknown>),
    queryFn: () => adminApi.listWebhooks(params),
    staleTime: 20_000,
  });
}

export function useAdminSystemHealth() {
  return useQuery({
    queryKey: queryKeys.admin.systemHealth,
    queryFn: () => adminApi.getSystemHealth(),
    refetchInterval: 30_000,
  });
}

export function useAdminAuditLogs(params?: ListAuditLogsParams) {
  return useQuery({
    queryKey: queryKeys.admin.auditLogs(params as Record<string, unknown>),
    queryFn: () => adminApi.listAuditLogs(params),
    staleTime: 15_000,
  });
}

export function useExtendTrial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, payload }: { tenantId: string; payload: ExtendTrialPayload }) =>
      adminApi.extendTrial(tenantId, payload),
    onSuccess: (_data, variables) => {
      toast.success(`Trial extended by ${variables.payload.days} days`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to extend trial'));
    },
  });
}

export function useRenewSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tenantId,
      payload,
    }: {
      tenantId: string;
      payload: RenewSubscriptionPayload;
    }) => adminApi.renewSubscription(tenantId, payload),
    onSuccess: (data) => {
      const suffix = data?.invoiceNumber ? ` (${data.invoiceNumber})` : '';
      toast.success(`Subscription renewed successfully${suffix}`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to renew subscription'));
    },
  });
}

export function useUpdateSubscriptionStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tenantId,
      payload,
    }: {
      tenantId: string;
      payload: UpdateSubscriptionStatusPayload;
    }) => adminApi.updateSubscriptionStatus(tenantId, payload),
    onSuccess: (_data, variables) => {
      toast.success(`Subscription status updated to ${variables.payload.status}`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update subscription status'));
    },
  });
}

export function useUpdateUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: UpdateUserStatusPayload }) =>
      adminApi.updateUserStatus(userId, payload),
    onSuccess: (_data, variables) => {
      if (variables.payload.isActive === false) {
        toast.success('User deactivated and active sessions revoked');
      } else if (variables.payload.isActive === true) {
        toast.success('User reactivated');
      } else {
        toast.success('User sessions revoked');
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update user'));
    },
  });
}

export function useRetryFailedQueueJobs() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ queueName, reason }: { queueName: string; reason: string }) =>
      adminApi.retryFailedQueueJobs(queueName, reason),
    onSuccess: (data) => {
      toast.success(`Retried ${data.retriedCount} failed job(s) in ${data.queueName}`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to retry queue jobs'));
    },
  });
}

export function useCleanFailedQueueJobs() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ queueName, reason }: { queueName: string; reason: string }) =>
      adminApi.cleanFailedQueueJobs(queueName, reason),
    onSuccess: (data) => {
      toast.success(`Cleared ${data.removedCount} failed job(s) in ${data.queueName}`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to clear queue jobs'));
    },
  });
}

export function useTriggerSystemScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      scanType,
      reason,
    }: {
      scanType: 'low-stock' | 'expiry' | 'anomalies' | 'search-sync';
      reason: string;
    }) => adminApi.triggerSystemScan(scanType, reason),
    onSuccess: (data) => {
      toast.success(`Triggered ${data.scanType} successfully`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to trigger system task'));
    },
  });
}
