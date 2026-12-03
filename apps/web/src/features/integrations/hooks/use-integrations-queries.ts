import { useQuery } from '@tanstack/react-query';
import { integrationsApi } from '../services/integrations-api';
import { queryKeys } from '@/lib/query-keys';

export function useIntegrationKeys(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.integrations.keys,
    queryFn: () => integrationsApi.listKeys(),
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  });
}
