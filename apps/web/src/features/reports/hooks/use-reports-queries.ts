import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query';
import type {
  AnomalyQuery,
  UpdateAnomalyStatusPayload,
} from '@dispenco/types';
import { reportsApi, GetSalesReportParams } from '../services/reports-api';
import { anomaliesApi } from '../services/anomalies-api';
import { auditApi, AuditLogFilterParams } from '../services/audit-api';
import { queryKeys } from '@/lib/query-keys';

function keepSameStoreReportData(storeId?: string) {
  return (previousData: any, previousQuery: any) => {
    if (!previousData || !previousQuery) return undefined;
    const prevKey = previousQuery.queryKey as unknown[];
    const prevStore = (prevKey?.[2] as { storeId?: string })?.storeId;
    const currentStore = storeId ?? 'all';
    if (prevStore !== currentStore) return undefined;
    return previousData;
  };
}

export function useSalesReport(
  params: GetSalesReportParams,
  options?: { enabled?: boolean }
) {
  const { storeId, ...filterParams } = params;

  return useQuery({
    queryKey: queryKeys.reports.sales(storeId, filterParams),
    queryFn: () => reportsApi.getSalesReport(params),
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
    placeholderData: keepSameStoreReportData(storeId),
  });
}

export function useOrgOverview(
  params?: { startDate?: string; endDate?: string },
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.reports.orgOverview(params),
    queryFn: () => reportsApi.getOrgOverview(params),
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  });
}

export function useAnomalies(
  params?: AnomalyQuery,
  options?: { enabled?: boolean }
) {
  const { storeId, ...filterParams } = params ?? {};

  return useQuery({
    queryKey: queryKeys.reports.anomalies(
      storeId,
      filterParams as Record<string, unknown>
    ),
    queryFn: () => anomaliesApi.getAnomalies(params),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
    placeholderData: keepSameStoreReportData(storeId),
  });
}

export function useAnomaliesSummary(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.reports.anomaliesSummary,
    queryFn: () => anomaliesApi.getSummary(),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
  });
}

export function useRunAnomalyScan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (storeId?: string) => anomaliesApi.triggerScan(storeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reports.anomaliesRoot });
      queryClient.invalidateQueries({
        queryKey: queryKeys.reports.anomaliesSummary,
      });
    },
  });
}

export function useReviewAnomaly() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      flagId,
      payload,
    }: {
      flagId: string;
      payload: UpdateAnomalyStatusPayload;
    }) => anomaliesApi.updateStatus(flagId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reports.anomaliesRoot });
      queryClient.invalidateQueries({
        queryKey: queryKeys.reports.anomaliesSummary,
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.reports.auditRoot });
      queryClient.invalidateQueries({ queryKey: queryKeys.reports.auditSummaryRoot });
    },
  });
}

export function useAuditLogs(
  params?: AuditLogFilterParams,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.reports.audit(params as Record<string, unknown>),
    queryFn: () => auditApi.getAuditLogs(params),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });
}

export function useAuditSummary(
  params?: AuditLogFilterParams,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.reports.auditSummary(params as Record<string, unknown>),
    queryFn: () => auditApi.getAuditSummary(params),
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });
}
