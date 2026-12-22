/**
 * Centralized TanStack Query Key Factory
 *
 * Scopes query keys hierarchically to enable targeted cache invalidation
 * (e.g., invalidating ['inventory', { storeId: 'xyz' }] busts only that store's queries,
 * while invalidating ['inventory'] busts all inventory queries across all stores).
 */
export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  stores: {
    all: ['stores'] as const,
    withArchived: ['stores', 'with-archived'] as const,
    chainOverview: ['stores', 'chain-overview'] as const,
    detail: (id: string) => ['stores', 'detail', id] as const,
  },
  billing: {
    subscription: ['billing', 'subscription'] as const,
    invoices: ['billing', 'invoices'] as const,
  },
  inventory: {
    root: ['inventory'] as const,
    all: (storeId?: string) => ['inventory', { storeId: storeId ?? 'all' }] as const,
    aggregation: (storeId?: string, params?: Record<string, unknown>) =>
      [...queryKeys.inventory.all(storeId), 'aggregation', params ?? {}] as const,
    products: (storeId?: string, params?: Record<string, unknown>) =>
      [...queryKeys.inventory.all(storeId), 'products', params ?? {}] as const,
    batches: (productId: string, storeId?: string) =>
      [...queryKeys.inventory.all(storeId), 'batches', productId] as const,
    expiryRisk: (storeId?: string, params?: Record<string, unknown> | number) =>
      [
        ...queryKeys.inventory.all(storeId),
        'expiry-risk',
        typeof params === 'number' ? { timeframeDays: params } : (params ?? {}),
      ] as const,
    lowStock: (storeId?: string) =>
      [...queryKeys.inventory.all(storeId), 'low-stock'] as const,
  },
  sales: {
    all: (storeId?: string) => ['sales', { storeId: storeId ?? 'all' }] as const,
    recent: (storeId?: string, limit?: number) =>
      [...queryKeys.sales.all(storeId), 'recent', limit ?? 10] as const,
    detail: (id: string) => ['sales', 'detail', id] as const,
    returns: (storeId?: string, params?: Record<string, unknown>) =>
      [...queryKeys.sales.all(storeId), 'returns', params ?? {}] as const,
  },
  reports: {
    root: ['reports'] as const,
    sales: (storeId?: string, params?: Record<string, unknown>) =>
      ['reports', 'sales', { storeId: storeId ?? 'all', ...(params ?? {}) }] as const,
    anomaliesRoot: ['reports', 'anomalies'] as const,
    anomalies: (storeId?: string, params?: Record<string, unknown>) =>
      ['reports', 'anomalies', { storeId: storeId ?? 'all', ...(params ?? {}) }] as const,
    anomaliesSummary: ['reports', 'anomalies-summary'] as const,
    auditRoot: ['reports', 'audit'] as const,
    audit: (params?: Record<string, unknown>) =>
      ['reports', 'audit', params ?? {}] as const,
    auditSummaryRoot: ['reports', 'audit-summary'] as const,
    auditSummary: (params?: Record<string, unknown>) =>
      ['reports', 'audit-summary', params ?? {}] as const,
    orgOverview: (params?: Record<string, unknown>) =>
      ['reports', 'org-overview', params ?? {}] as const,
  },
  transfers: {
    all: ['transfers'] as const,
    list: (storeId?: string, params?: Record<string, unknown>) =>
      ['transfers', { storeId: storeId ?? 'all', ...(params ?? {}) }] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    list: (authorityKey: string | null, unreadOnly?: boolean) =>
      ['notifications', { authority: authorityKey ?? 'anonymous', unreadOnly: Boolean(unreadOnly) }] as const,
  },
  suppliers: {
    all: ['suppliers'] as const,
    list: (search?: string) => ['suppliers', 'list', { search: search ?? '' }] as const,
  },
  roles: {
    all: ['roles'] as const,
    list: ['roles', 'list'] as const,
    users: ['roles', 'users'] as const,
    permissions: ['roles', 'permissions'] as const,
  },
  integrations: {
    all: ['integrations'] as const,
    keys: ['integrations', 'keys'] as const,
  },
  customers: {
    all: ['customers'] as const,
    list: (params?: Record<string, unknown>) => ['customers', 'list', params ?? {}] as const,
    detail: (id: string) => ['customers', 'detail', id] as const,
    ledger: (id: string) => ['customers', 'ledger', id] as const,
  },
  taxRates: {
    all: ['tax-rates'] as const,
    byStore: (storeId?: string) => ['tax-rates', { storeId: storeId ?? 'default' }] as const,
  },
  prescriptions: {
    all: (storeId?: string) => ['prescriptions', { storeId: storeId ?? 'all' }] as const,
    list: (storeId?: string, params?: Record<string, unknown>) =>
      [...queryKeys.prescriptions.all(storeId), 'list', params ?? {}] as const,
    detail: (id: string) => ['prescriptions', 'detail', id] as const,
  },
  purchases: {
    all: (storeId?: string) => ['purchases', { storeId: storeId ?? 'all' }] as const,
    list: (storeId?: string, params?: Record<string, unknown>) =>
      [...queryKeys.purchases.all(storeId), 'list', params ?? {}] as const,
    detail: (id: string) => ['purchases', 'detail', id] as const,
    suggestions: (storeId?: string, params?: Record<string, unknown>) =>
      [...queryKeys.purchases.all(storeId), 'suggestions', params ?? {}] as const,
  },
  admin: {
    all: ['admin'] as const,
    overview: ['admin', 'overview'] as const,
    tenants: (params?: Record<string, unknown>) => ['admin', 'tenants', params ?? {}] as const,
    tenantDetail: (tenantId: string) => ['admin', 'tenant', tenantId] as const,
    users: (params?: Record<string, unknown>) => ['admin', 'users', params ?? {}] as const,
    invoices: (params?: Record<string, unknown>) => ['admin', 'invoices', params ?? {}] as const,
    webhooks: (params?: Record<string, unknown>) => ['admin', 'webhooks', params ?? {}] as const,
    systemHealth: ['admin', 'system-health'] as const,
    auditLogs: (params?: Record<string, unknown>) => ['admin', 'audit-logs', params ?? {}] as const,
  },
} as const;

