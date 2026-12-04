import { useQuery } from '@tanstack/react-query';
import { reportsApi, GetSalesReportParams } from '../services/reports-api';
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
