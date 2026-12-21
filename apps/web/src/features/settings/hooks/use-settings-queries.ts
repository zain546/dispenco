'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getErrorMessage } from '@/lib/errors';
import { storesApi, type UpdateStorePayload } from '@/lib/stores-api';
import { taxRatesApi, type TaxRateData } from '../services/tax-rates-api';
import { useAuth } from '@/context/auth-context';
import { useStore } from '@/context/store-context';

export function useTaxRates(enabled = true) {
  return useQuery({
    queryKey: queryKeys.taxRates.all,
    queryFn: () => taxRatesApi.getTaxRates(),
    enabled,
    staleTime: 60_000,
  });
}

export function useCreateTaxRate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TaxRateData) => taxRatesApi.createTaxRate(payload),
    onSuccess: () => {
      toast.success('Tax rate created');
      void queryClient.invalidateQueries({ queryKey: queryKeys.taxRates.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create tax rate'));
    },
  });
}

export function useUpdateTaxRate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<TaxRateData> }) =>
      taxRatesApi.updateTaxRate(id, payload),
    onSuccess: () => {
      toast.success('Tax rate updated');
      void queryClient.invalidateQueries({ queryKey: queryKeys.taxRates.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update tax rate'));
    },
  });
}

export function useDeleteTaxRate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => taxRatesApi.deleteTaxRate(id),
    onSuccess: () => {
      toast.success('Tax rate removed');
      void queryClient.invalidateQueries({ queryKey: queryKeys.taxRates.all });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to delete tax rate'));
    },
  });
}

export function useAllStoresWithArchived(enabled = true) {
  return useQuery({
    queryKey: queryKeys.stores.withArchived,
    queryFn: async () => {
      const res = await storesApi.getStores({ includeArchived: true });
      return res.data ?? [];
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useUpdateStore() {
  const queryClient = useQueryClient();
  const { refreshStores } = useStore();
  const { refreshSession } = useAuth();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateStorePayload }) =>
      storesApi.updateStore(id, payload),
    onSuccess: async () => {
      toast.success('Store settings saved');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        refreshStores(),
        refreshSession(),
      ]);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update store settings'));
    },
  });
}

export function useDeleteStore() {
  const queryClient = useQueryClient();
  const { refreshStores } = useStore();
  const { refreshSession } = useAuth();
  return useMutation({
    mutationFn: (id: string) => storesApi.deleteStore(id),
    onSuccess: async () => {
      toast.success('Store branch archived');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        refreshStores(),
        refreshSession(),
      ]);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to archive store branch'));
    },
  });
}

export function useRestoreStore() {
  const queryClient = useQueryClient();
  const { refreshStores } = useStore();
  const { refreshSession } = useAuth();
  return useMutation({
    mutationFn: (id: string) => storesApi.updateStore(id, { isActive: true }),
    onSuccess: async () => {
      toast.success('Branch restored and active again');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        refreshStores(),
        refreshSession(),
      ]);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to restore store branch'));
    },
  });
}

export function usePermanentDeleteStore() {
  const queryClient = useQueryClient();
  const { refreshStores } = useStore();
  const { refreshSession } = useAuth();
  return useMutation({
    mutationFn: (id: string) => storesApi.deleteStore(id, { permanent: true }),
    onSuccess: async (res) => {
      toast.success(res?.message || 'Branch permanently deleted');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        refreshStores(),
        refreshSession(),
      ]);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to permanently delete store branch'));
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { user, storeName, login, refreshSession } = useAuth();
  return useMutation({
    mutationFn: async (payload: { name?: string; phone?: string }) => {
      const { data } = await apiClient.patch<{
        success: boolean;
        user?: { name?: string; phone?: string | null };
      }>('/auth/me', payload);
      return data;
    },
    onSuccess: async (data) => {
      toast.success('Profile updated');
      // Apply the returned profile immediately so even if Redis session cache lags, UI reflects saved values
      if (user && data?.user) {
        login(
          {
            ...user,
            name: data.user.name ?? user.name,
            phone: data.user.phone !== undefined ? data.user.phone : user.phone,
          },
          storeName || user.storeName || undefined,
        );
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.roles.users }),
        refreshSession(),
      ]);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update profile'));
    },
  });
}

export function useChangePassword() {
  const { refreshSession } = useAuth();
  return useMutation({
    mutationFn: async (payload: { currentPassword: string; newPassword: string }) => {
      const { data } = await apiClient.post('/auth/change-password', payload);
      return data as { success: boolean; message?: string };
    },
    onSuccess: async (data) => {
      toast.success(data?.message || 'Password updated. All other devices have been signed out.');
      await refreshSession();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update password'));
    },
  });
}

export function useRevokeOtherSessions() {
  const { refreshSession } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post('/auth/revoke-other-sessions');
      return data as { success: boolean; message?: string };
    },
    onSuccess: async (data) => {
      toast.success(data?.message || 'Signed out of all other devices');
      await refreshSession();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to sign out other devices'));
    },
  });
}
