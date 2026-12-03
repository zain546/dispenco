import { useQuery } from '@tanstack/react-query';
import { rolesApi } from '../services/roles-api';
import { queryKeys } from '@/lib/query-keys';

export function useRoles(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.roles.list,
    queryFn: () => rolesApi.getRoles(),
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  });
}

export function useStaffUsers(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.roles.users,
    queryFn: () => rolesApi.getUsers(),
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  });
}

export function usePermissionsCatalog(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.roles.permissions,
    queryFn: () => rolesApi.getPermissions(),
    enabled: options?.enabled ?? true,
    staleTime: 10 * 60 * 1000,
  });
}
