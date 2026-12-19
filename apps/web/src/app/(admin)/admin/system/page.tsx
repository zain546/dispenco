'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { StatusBadge } from '@/components/ui/status-badge';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/table-skeleton';
import { useAdminAuditLogs, useAdminSystemHealth } from '@/features/admin/hooks/use-admin';
import {
  formatAdminDateTime,
  formatAuditAction,
} from '@/features/admin/components/admin-status-badge';

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export default function AdminSystemPage() {
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const healthQuery = useAdminSystemHealth();
  const auditQuery = useAdminAuditLogs({
    page,
    limit: 25,
    action: actionFilter === 'ALL' ? undefined : actionFilter,
  });

  const health = healthQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health & Audit Log"
        description="Live infrastructure diagnostics (PostgreSQL, Redis, Meilisearch, BullMQ) and immutable founder audit history."
        icon={Activity}
        badge={
          health ? (
            <StatusBadge
              variant={health.status === 'ok' ? 'success' : 'destructive'}
              label={health.status === 'ok' ? 'All Systems Healthy' : 'Degraded'}
            />
          ) : undefined
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs gap-1.5"
            onClick={() => {
              void healthQuery.refetch();
              void auditQuery.refetch();
            }}
            disabled={healthQuery.isFetching || auditQuery.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </Button>
        }
      />

      {/* Infrastructure Health Cards */}
      {healthQuery.isError ? (
        <ErrorState
          title="Unable to Read System Health"
          onRetry={() => void healthQuery.refetch()}
          isRetrying={healthQuery.isFetching}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="PostgreSQL"
              value={health?.database.status === 'connected' ? 'Connected' : 'Disconnected'}
              caption={
                health?.database.latencyMs !== undefined
                  ? `Latency: ${health.database.latencyMs}ms`
                  : undefined
              }
              icon={Database}
              variant={health?.database.status === 'connected' ? 'success' : 'destructive'}
              isLoading={healthQuery.isLoading}
            />
            <StatCard
              label="Redis / BullMQ"
              value={health?.redis.status === 'connected' ? 'Connected' : 'Disconnected'}
              caption={
                health ? `${health.queues.length} queues monitored` : undefined
              }
              icon={Server}
              variant={health?.redis.status === 'connected' ? 'success' : 'destructive'}
              isLoading={healthQuery.isLoading}
            />
            <StatCard
              label="Meilisearch"
              value={health?.meilisearch.status === 'connected' ? 'Connected' : 'Fallback'}
              caption={
                health?.meilisearch.status === 'connected'
                  ? 'Fuzzy search active'
                  : 'Using PostgreSQL search fallback'
              }
              icon={Search}
              variant={health?.meilisearch.status === 'connected' ? 'success' : 'warning'}
              isLoading={healthQuery.isLoading}
            />
            <StatCard
              label="API Runtime"
              value={health ? formatUptime(health.uptimeSeconds) : '—'}
              caption={
                health
                  ? `${health.nodeVersion} • RSS ${health.memoryMb.rss} MB (Heap ${health.memoryMb.heapUsed} MB)`
                  : undefined
              }
              icon={Cpu}
              isLoading={healthQuery.isLoading}
            />
          </div>

          {health && health.queues.length > 0 && (
            <Card className="rounded-2xl border-border/80 overflow-hidden">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Background Queues (BullMQ)</CardTitle>
                <CardDescription className="text-xs">
                  Scheduled low-stock, expiry, anomaly scans, and outbound notification jobs.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Queue</TableHead>
                      <TableHead className="text-right">Waiting</TableHead>
                      <TableHead className="text-right">Active</TableHead>
                      <TableHead className="text-right">Delayed</TableHead>
                      <TableHead className="text-right">Completed</TableHead>
                      <TableHead className="text-right">Failed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {health.queues.map((q) => (
                      <TableRow key={q.name}>
                        <TableCell className="font-mono text-xs font-medium">{q.name}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{q.waiting}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{q.active}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{q.delayed}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-success">
                          {q.completed}
                        </TableCell>
                        <TableCell
                          className={`text-right text-xs tabular-nums ${
                            q.failed > 0 ? 'text-destructive font-semibold' : 'text-muted-foreground'
                          }`}
                        >
                          {q.failed}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Platform Audit Log */}
      <Card className="rounded-2xl border-border/80 overflow-hidden">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Founder Audit Log</CardTitle>
            <CardDescription className="text-xs">
              Every subscription renewal, trial extension, status override, and user support action.
            </CardDescription>
          </div>

          <Select
            value={actionFilter}
            onValueChange={(val) => {
              setActionFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-52 h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Actions</SelectItem>
              <SelectItem value="SUBSCRIPTION_RENEW">Renewed Subscription</SelectItem>
              <SelectItem value="SUBSCRIPTION_EXTEND_TRIAL">Extended Trial</SelectItem>
              <SelectItem value="SUBSCRIPTION_UPDATE_STATUS">Updated Status</SelectItem>
              <SelectItem value="USER_TOGGLE_ACTIVE">Toggled User Active</SelectItem>
              <SelectItem value="USER_REVOKE_SESSIONS">Revoked Sessions</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>

        <CardContent className="p-0">
          {auditQuery.isError ? (
            <ErrorState
              onRetry={() => void auditQuery.refetch()}
              isRetrying={auditQuery.isFetching}
            />
          ) : auditQuery.isLoading ? (
            <div className="p-4">
              <TableSkeleton rows={6} columns={5} />
            </div>
          ) : !auditQuery.data?.items.length ? (
            <EmptyState
              icon={ShieldAlert}
              title="No Audit Entries Yet"
              description="Platform admin actions will appear here automatically."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Action</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead>Pharmacy</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead className="text-right">Timestamp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditQuery.data.items.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs font-medium">
                          {formatAuditAction(log.action)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {log.actorEmail}
                        </TableCell>
                        <TableCell className="text-xs">
                          {log.targetTenantId ? (
                            <Link
                              href={`/admin/tenants/${log.targetTenantId}`}
                              className="font-medium hover:text-primary"
                            >
                              {log.targetTenantName || log.targetTenantId}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="text-xs max-w-md">{log.reason}</TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                          {formatAdminDateTime(log.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {auditQuery.data.meta.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-border/70 text-xs text-muted-foreground">
                  <span>
                    Page {auditQuery.data.meta.page} of {auditQuery.data.meta.totalPages} (
                    {auditQuery.data.meta.total} entries)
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
                      disabled={page >= auditQuery.data.meta.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
