'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, KeyRound, Search, UserCheck, UserX, Users } from 'lucide-react';
import type { AdminUserSummary } from '@dispenco/types';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { useAdminUsers, useUpdateUserStatus } from '@/features/admin/hooks/use-admin';
import { formatAdminDate } from '@/features/admin/components/admin-status-badge';

type UserActionModalState = {
  user: AdminUserSummary;
  mode: 'deactivate' | 'activate' | 'revoke';
} | null;

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<UserActionModalState>(null);
  const [reason, setReason] = useState('');

  const { data, isLoading, isError, refetch, isFetching } = useAdminUsers({
    page,
    limit: 20,
    search: search.trim() || undefined,
    isActive: activeFilter === 'all' ? undefined : activeFilter === 'active',
  });

  const updateMutation = useUpdateUserStatus();

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || reason.trim().length < 3) return;

    const payload =
      modal.mode === 'deactivate'
        ? { isActive: false, revokeSessions: true, reason: reason.trim() }
        : modal.mode === 'activate'
          ? { isActive: true, reason: reason.trim() }
          : { revokeSessions: true, reason: reason.trim() };

    await updateMutation.mutateAsync({ userId: modal.user.id, payload });
    setReason('');
    setModal(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Users"
        description="Search users across all pharmacies, suspend accounts, or revoke active login sessions."
        icon={Users}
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
            value={activeFilter}
            onValueChange={(val) => {
              setActiveFilter(val as 'all' | 'active' | 'inactive');
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-40 h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Users</SelectItem>
              <SelectItem value="active">Active Only</SelectItem>
              <SelectItem value="inactive">Inactive Only</SelectItem>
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
                              onClick={() => {
                                setReason('');
                                setModal({ user: u, mode: 'revoke' });
                              }}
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
                                onClick={() => {
                                  setReason('');
                                  setModal({ user: u, mode: 'deactivate' });
                                }}
                              >
                                <UserX className="size-3" />
                                Deactivate
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-success hover:text-success hover:bg-success/10 gap-1"
                                onClick={() => {
                                  setReason('');
                                  setModal({ user: u, mode: 'activate' });
                                }}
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
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2"
                    disabled={page >= data.meta.totalPages}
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

      <Dialog open={Boolean(modal)} onOpenChange={(open) => !open && setModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {modal?.mode === 'deactivate'
                ? 'Deactivate User Account'
                : modal?.mode === 'activate'
                  ? 'Reactivate User Account'
                  : 'Revoke Active Sessions'}
            </DialogTitle>
            <DialogDescription>
              {modal && (
                <>
                  Target: <span className="font-medium text-foreground">{modal.user.name}</span> (
                  {modal.user.email}) in {modal.user.tenantName}.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleActionSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="user-action-reason">Audit Reason (required)</Label>
              <Textarea
                id="user-action-reason"
                placeholder="e.g. Owner reported compromised password via support"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                required
                minLength={3}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={modal?.mode === 'deactivate' ? 'destructive' : 'default'}
                disabled={updateMutation.isPending || reason.trim().length < 3}
              >
                {updateMutation.isPending ? 'Saving...' : 'Confirm'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
