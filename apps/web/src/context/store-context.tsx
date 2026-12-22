'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { storesApi, StoreData, CreateStorePayload } from '@/lib/stores-api';
import { queryKeys } from '@/lib/query-keys';
import { DEFAULT_STORE_CURRENCY, normalizeCurrencyCode } from '@/lib/currency';
import { setActiveCurrency } from '@/lib/format';
import { useAuth } from './auth-context';
import { toast } from 'sonner';

interface StoreContextType {
  stores: StoreData[];
  activeStoreId: string;
  activeStore: StoreData | null;
  currency: string;
  isAllStores: boolean;
  isMultiStore: boolean;
  storeCount: number;
  isLoading: boolean;
  isStoreReady: boolean;
  setActiveStoreId: (storeId: string) => void;
  refreshStores: () => Promise<void>;
  createStore: (payload: CreateStorePayload) => Promise<StoreData | null>;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const ACTIVE_STORE_STORAGE_KEY = 'dispenco_active_store_id';
const CACHED_STORES_STORAGE_PREFIX = 'dispenco_cached_stores';

function getScopedStoresCacheKey(tenantId?: string, userId?: string): string | null {
  if (!tenantId || !userId) return null;
  return `${CACHED_STORES_STORAGE_PREFIX}:${tenantId}:${userId}`;
}

function isConnectivityError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (!err || typeof err !== 'object') return false;
  const axiosErr = err as { response?: { status?: number }; code?: string; message?: string };
  if (axiosErr.response) return false;
  return (
    axiosErr.code === 'ERR_NETWORK' ||
    axiosErr.code === 'ECONNABORTED' ||
    axiosErr.message === 'Network Error' ||
    !axiosErr.response
  );
}

function readStoredActiveStoreId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(ACTIVE_STORE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredActiveStoreId(storeId: string) {
  if (typeof window === 'undefined') return;
  try {
    if (storeId) {
      window.localStorage.setItem(ACTIVE_STORE_STORAGE_KEY, storeId);
    } else {
      window.localStorage.removeItem(ACTIVE_STORE_STORAGE_KEY);
    }
  } catch {
    /* Storage is optional */
  }
}

function readCachedStores(cacheKey: string | null): StoreData[] {
  if (typeof window === 'undefined' || !cacheKey) return [];
  try {
    const raw = window.localStorage.getItem(cacheKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreData[]) : [];
  } catch {
    return [];
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();
  const [activeStoreId, setActiveStoreIdState] = useState<string>('');

  const userId = user?.id;
  const tenantId = user?.tenantId;
  const userStoreId = user?.storeId;
  const cacheKey = getScopedStoresCacheKey(tenantId, userId);
  const isQueryEnabled = !authLoading && Boolean(userId);

  const {
    data: queryStores,
    isLoading: isQueryLoading,
    refetch: refetchStoresQuery,
  } = useQuery<StoreData[]>({
    queryKey: queryKeys.stores.all,
    enabled: isQueryEnabled,
    networkMode: 'offlineFirst',
    staleTime: 60_000,
    refetchOnReconnect: true,
    queryFn: async () => {
      try {
        const res = await storesApi.getStores();
        const activeList = (res?.data ?? []).filter((s) => s.isActive);
        if (cacheKey) {
          try {
            window.localStorage.setItem(cacheKey, JSON.stringify(activeList));
          } catch {
            /* Storage is optional */
          }
        }
        return activeList;
      } catch (err) {
        if (isConnectivityError(err)) {
          const cached = readCachedStores(cacheKey);
          if (cached.length > 0) {
            return cached;
          }
        }
        throw err;
      }
    },
  });

  const stores = useMemo<StoreData[]>(
    () => (userId ? (queryStores ?? []) : []),
    [userId, queryStores],
  );

  const isLoading = authLoading || (Boolean(userId) && isQueryLoading);

  // Resolve and maintain activeStoreId whenever authenticated stores or user changes
  useEffect(() => {
    if (authLoading) return;

    if (!userId) {
      setActiveStoreIdState('');
      return;
    }

    if (isQueryLoading) return;

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

    if (stores.length === 0) {
      if (!isOffline) {
        setActiveStoreIdState('');
        writeStoredActiveStoreId('');
      }
      return;
    }

    // Keep current selection if still valid
    if (activeStoreId === 'all' && stores.length > 1) return;
    if (activeStoreId && stores.some((s) => s.id === activeStoreId)) return;

    // Otherwise resolve from persisted preference -> user's assigned store -> first active branch
    const storedId = readStoredActiveStoreId();
    if (storedId === 'all' && stores.length > 1) {
      setActiveStoreIdState('all');
    } else if (storedId && stores.some((s) => s.id === storedId)) {
      setActiveStoreIdState(storedId);
    } else if (userStoreId && stores.some((s) => s.id === userStoreId)) {
      setActiveStoreIdState(userStoreId);
      writeStoredActiveStoreId(userStoreId);
    } else {
      const fallbackId = stores[0].id;
      setActiveStoreIdState(fallbackId);
      writeStoredActiveStoreId(fallbackId);
    }
  }, [authLoading, userId, userStoreId, isQueryLoading, stores, activeStoreId]);

  const setActiveStoreId = useCallback(
    (storeId: string) => {
      if (storeId === 'all' || stores.some((s) => s.id === storeId) || !storeId) {
        setActiveStoreIdState(storeId);
        writeStoredActiveStoreId(storeId);
      }
    },
    [stores],
  );

  const refreshStores = useCallback(async () => {
    if (!userId) return;
    await queryClient.invalidateQueries({ queryKey: queryKeys.stores.all });
    await refetchStoresQuery();
  }, [userId, queryClient, refetchStoresQuery]);

  const createStore = useCallback(
    async (payload: CreateStorePayload): Promise<StoreData | null> => {
      try {
        const res = await storesApi.createStore(payload);
        if (res?.data) {
          toast.success(`Store branch "${res.data.name}" created successfully!`);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.stores.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.stores.chainOverview }),
          ]);
          await refetchStoresQuery();
          setActiveStoreIdState(res.data.id);
          writeStoredActiveStoreId(res.data.id);
          return res.data;
        }
        return null;
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'Failed to create store branch';
        toast.error(msg);
        throw err;
      }
    },
    [queryClient, refetchStoresQuery],
  );

  const activeStore = useMemo(
    () => (activeStoreId === 'all' ? null : stores.find((s) => s.id === activeStoreId) || null),
    [activeStoreId, stores],
  );

  const isAllStores = activeStoreId === 'all';
  const isStoreReady = !isLoading && (Boolean(activeStoreId) || stores.length === 0);
  const currency = normalizeCurrencyCode(
    activeStore?.currency || stores[0]?.currency || DEFAULT_STORE_CURRENCY,
  );

  // Sync module-level formatter synchronously so child renders and non-hook helpers see the latest store currency immediately.
  setActiveCurrency(currency);

  useEffect(() => {
    setActiveCurrency(currency);
  }, [currency]);

  const contextValue = useMemo<StoreContextType>(
    () => ({
      stores,
      activeStoreId,
      activeStore,
      currency,
      isAllStores,
      isMultiStore: stores.length > 1,
      storeCount: stores.length,
      isLoading,
      isStoreReady,
      setActiveStoreId,
      refreshStores,
      createStore,
    }),
    [
      stores,
      activeStoreId,
      activeStore,
      currency,
      isAllStores,
      isLoading,
      isStoreReady,
      setActiveStoreId,
      refreshStores,
      createStore,
    ],
  );

  return (
    <StoreContext.Provider value={contextValue}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}

export function useCurrency(): string {
  return useStore().currency;
}
