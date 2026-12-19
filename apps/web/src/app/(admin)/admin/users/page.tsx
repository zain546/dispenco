'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, KeyRound, Search, UserCheck, UserX, Users, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import { StatusBadge } from '@/components/ui/status-badge';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/table-skeleton';
import { useAuth } from '@/context/auth-context';
import { useAdminUsers } from '@/features/admin/hooks/use-admin';
import { useDebouncedValue } from '@/features/admin/hooks/use-debounced-value';
import { formatAdminDate } from '@/features/admin/components/admin-status-badge';
import {
  UserActionDialog,
  type UserActionTarget,
} from '@/features/admin/components/user-action-dialog';

function AdminUsersContent() {
  const { user: currentUser } = useAuth();
  const searchParams = useSearchParams();
  const [tenantIdFilter, setTenantIdFilter] = useState<string | undefined>(
    searchParams.get('tenantId') || undefined,
  );
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [roleFilter, setRoleFilter] = useState<'all' | 'active' | 'inactive' | 'admins'>('all');
  const [page, setPage] = useState(1);
  const [actionTarget, setActionTarget] = useState<UserActionTarget | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useAdminUsers({
    page,
    limit: 20,
    search: debouncedSearch || undefined,
    tenantId: tenantIdFilter,
    isActive: roleFilter === 'active' ? true : roleFilter === 'inactive' ? false : undefined,
    isPlatformAdmin: roleFilter === 'admins' ? true : undefined,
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
        title="Platform Users"
        description="Search users across all pharmacies, suspend accounts, or revoke active login sessions."
        icon={Users}
        badge={
          tenantIdFilter ? (
            <Badge variant="secondary" className="gap-1 text-xs">
              <span>Tenant filtered</span>
              <button
                type="button"
                aria-label="Clear tenant filter"
                onClick={() => {
                  setTenantIdFilter(undefined);
                  setPage(1);
                }}
                className="ml-0.5 hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ) : undefined
        }
      />

      <Card className="rounded-2xl border-border/80">
        <CardContent className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search by user name, email, phone, or pharmacy name..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <Select
            value={roleFilter}
            onValueChange={(val) => {
              setRoleFilter(val as 'all' | 'active' | 'inactive' | 'admins');
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-44 h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Users</SelectItem>
              <SelectItem value="active">Active Only</SelectItem>
              <SelectItem value="inactive">Inactive Only</SelectItem>
              <SelectItem value="admins">Platform Admins</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border/80 overflow-hidden">
        {isError ? (
          <ErrorState onRetry={() => void refetch()} isRetrying={isFetching} />
        ) : isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={6} columns={6} />
          </div>
        ) : !data?.items.length ? (
          <EmptyState
            icon={Users}
            title="No Users Found"
            description="Adjust your search term or status filter."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Pharmacy</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="text-right">Support Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="font-medium text-foreground flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {u.isPlatformAdmin && (
                              <Badge variant="secondary" className="text-[10px]">
                                Platform Admin
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {u.email}
                            {u.phone ? ` • ${u.phone}` : ''}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/admin/tenants/${u.tenantId}`}
                            className="text-xs font-medium hover:text-primary"
                          >
                            {u.tenantName}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {u.roles.map((r) => (
                              <Badge key={r} variant="outline" className="text-[10px]">
                                {r}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            variant={u.isActive ? 'success' : 'destructive'}
                            label={u.isActive ? 'Active' : 'Inactive'}
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {formatAdminDate(u.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              onClick={() => setActionTarget({ user: u, mode: 'revoke' })}
                            >
                              <KeyRound className="size-3" />
                              Revoke Sessions
                            </Button>
                            {u.isActive ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={isSelf}
                                className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                                onClick={() => setActionTarget({ user: u, mode: 'deactivate' })}
                              >
                                <UserX className="size-3" />
                                Deactivate
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-success hover:text-success hover:bg-success/10 gap-1"
                                onClick={() => setActionTarget({ user: u, mode: 'activate' })}
                              >
                                <UserCheck className="size-3" />
                                Activate
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {data.meta.totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border/70 text-xs text-muted-foreground">
                <span>
                  Page {data.meta.page} of {data.meta.totalPages} ({data.meta.total} users)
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

      <UserActionDialog target={actionTarget} onClose={() => setActionTarget(null)} />
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} columns={6} />}>
      <AdminUsersContent />
    </Suspense>
  );
}
