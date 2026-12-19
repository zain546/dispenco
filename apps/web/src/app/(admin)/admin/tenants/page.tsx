'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Building2, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { AdminTenantStatusFilter } from '@dispenco/types';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/table-skeleton';
import { useAdminTenants } from '@/features/admin/hooks/use-admin';
import { useDebouncedValue } from '@/features/admin/hooks/use-debounced-value';
import {
  formatAdminDate,
  SubscriptionStatusBadge,
} from '@/features/admin/components/admin-status-badge';
import {
  ExtendTrialDialog,
  RenewSubscriptionDialog,
} from '@/features/admin/components/subscription-action-dialogs';

const VALID_STATUSES: AdminTenantStatusFilter[] = [
  'ALL',
  'ACTIVE',
  'TRIALING',
  'EXPIRING_SOON',
  'EXPIRED',
  'PAST_DUE',
  'CANCELED',
];

function AdminTenantsContent() {
  const searchParams = useSearchParams();
  const initialStatusParam = searchParams.get('status') as AdminTenantStatusFilter | null;
  const initialStatus =
    initialStatusParam && VALID_STATUSES.includes(initialStatusParam)
      ? initialStatusParam
      : 'ALL';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [status, setStatus] = useState<AdminTenantStatusFilter>(initialStatus);
  const [sortBy, setSortBy] = useState<'createdAt' | 'name' | 'expiresAt'>('createdAt');
  const [page, setPage] = useState(1);
  const [extendTarget, setExtendTarget] = useState<{ id: string; name: string } | null>(null);
  const [renewTarget, setRenewTarget] = useState<{
    id: string;
    name: string;
    pricePkr?: number;
  } | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useAdminTenants({
    page,
    limit: 20,
    search: debouncedSearch || undefined,
    status,
    sortBy,
    sortOrder: sortBy === 'name' || sortBy === 'expiresAt' ? 'asc' : 'desc',
  });

  const isSearchSettling = search.trim() !== debouncedSearch;

  useEffect(() => {
    if (data && page > data.meta.totalPages) {
      setPage(Math.max(1, data.meta.totalPages));
    }
  }, [data, page]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants & Subscriptions"
        description="Search all pharmacies, monitor real activity, and manage trials or renewals."
        icon={Building2}
      />

      {/* Filter Bar */}
      <Card className="rounded-2xl border-border/80">
        <CardContent className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search pharmacy name, owner name, email, or phone..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <Select
            value={status}
            onValueChange={(val) => {
              setStatus(val as AdminTenantStatusFilter);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-44 h-9 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="ACTIVE">Active Paid</SelectItem>
              <SelectItem value="TRIALING">Free Trial</SelectItem>
              <SelectItem value="EXPIRING_SOON">Expiring ≤ 7d</SelectItem>
              <SelectItem value="EXPIRED">Expired</SelectItem>
              <SelectItem value="PAST_DUE">Past Due</SelectItem>
              <SelectItem value="CANCELED">Canceled</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={sortBy}
            onValueChange={(val) => {
              setSortBy(val as 'createdAt' | 'name' | 'expiresAt');
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-40 h-9 text-xs">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="createdAt">Newest First</SelectItem>
              <SelectItem value="expiresAt">Expiring Soonest</SelectItem>
              <SelectItem value="name">Name (A–Z)</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Tenants Table */}
      <Card className="rounded-2xl border-border/80 overflow-hidden">
        {isError ? (
          <ErrorState onRetry={() => void refetch()} isRetrying={isFetching} />
        ) : isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={6} columns={6} />
          </div>
        ) : !data?.items.length ? (
          <EmptyState
            icon={Building2}
            title="No Matching Pharmacies"
            description="Try adjusting your search term or status filter."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pharmacy</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Subscription</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead>Usage</TableHead>
                    <TableHead>Last Sale</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((tenant) => (
                    <TableRow key={tenant.id}>
                      <TableCell>
                        <Link
                          href={`/admin/tenants/${tenant.id}`}
                          className="font-semibold text-foreground hover:text-primary transition-colors"
                        >
                          {tenant.name}
                        </Link>
                        <div className="text-[11px] text-muted-foreground">
                          Joined {formatAdminDate(tenant.createdAt)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium">{tenant.owner?.name || '—'}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {tenant.owner?.email || '—'}
                          {tenant.owner?.phone ? ` • ${tenant.owner.phone}` : ''}
                        </div>
                      </TableCell>
                      <TableCell>
                        {tenant.subscription ? (
                          <SubscriptionStatusBadge
                            status={tenant.subscription.effectiveStatus}
                            daysRemaining={tenant.subscription.daysRemaining}
                          />
                        ) : (
                          <SubscriptionStatusBadge status="TRIALING" />
                        )}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {formatAdminDate(tenant.subscription?.expiresAt)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {tenant.counts.stores}s • {tenant.counts.users}u • {tenant.counts.products}p •{' '}
                        {tenant.counts.sales} sales
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {formatAdminDate(tenant.lastSaleAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            disabled={tenant.subscription?.effectiveStatus === 'ACTIVE'}
                            onClick={() =>
                              setExtendTarget({ id: tenant.id, name: tenant.name })
                            }
                          >
                            +Trial
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() =>
                              setRenewTarget({
                                id: tenant.id,
                                name: tenant.name,
                                pricePkr: tenant.subscription?.pricePkr,
                              })
                            }
                          >
                            Renew
                          </Button>
                          <Button size="sm" variant="ghost" asChild className="h-7 text-xs">
                            <Link href={`/admin/tenants/${tenant.id}`}>Inspect</Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {data.meta.totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border/70 text-xs text-muted-foreground">
                <span>
                  Page {data.meta.page} of {data.meta.totalPages} ({data.meta.total} pharmacies)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2"
                    aria-label="Previous page"
                    disabled={isSearchSettling || page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2"
                    aria-label="Next page"
                    disabled={isSearchSettling || page >= data.meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {extendTarget && (
        <ExtendTrialDialog
          open={Boolean(extendTarget)}
          onOpenChange={(open) => !open && setExtendTarget(null)}
          tenantId={extendTarget.id}
          tenantName={extendTarget.name}
        />
      )}
      {renewTarget && (
        <RenewSubscriptionDialog
          open={Boolean(renewTarget)}
          onOpenChange={(open) => !open && setRenewTarget(null)}
          tenantId={renewTarget.id}
          tenantName={renewTarget.name}
          defaultPricePkr={renewTarget.pricePkr}
        />
      )}
    </div>
  );
}

export default function AdminTenantsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} columns={6} />}>
      <AdminTenantsContent />
    </Suspense>
  );
}
