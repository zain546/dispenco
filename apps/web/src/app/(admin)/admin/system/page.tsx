'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { PlatformAuditLogEntry } from '@dispenco/types';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  useAdminAuditLogs,
  useAdminSystemHealth,
  useCleanFailedQueueJobs,
  useRetryFailedQueueJobs,
  useTriggerSystemScan,
} from '@/features/admin/hooks/use-admin';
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

type SystemModalAction =
  | { kind: 'retry'; queueName: string }
  | { kind: 'clean'; queueName: string }
  | { kind: 'scan'; scanType: 'low-stock' | 'expiry' | 'anomalies' | 'search-sync'; label: string }
  | null;

export default function AdminSystemPage() {
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [systemAction, setSystemAction] = useState<SystemModalAction>(null);
  const [actionReason, setActionReason] = useState('');
  const [selectedAudit, setSelectedAudit] = useState<PlatformAuditLogEntry | null>(null);

  const healthQuery = useAdminSystemHealth();
  const auditQuery = useAdminAuditLogs({
    page,
    limit: 25,
    action: actionFilter === 'ALL' ? undefined : actionFilter,
  });

  const retryMutation = useRetryFailedQueueJobs();
  const cleanMutation = useCleanFailedQueueJobs();
  const scanMutation = useTriggerSystemScan();

  useEffect(() => {
    if (systemAction) {
      setActionReason(
        systemAction.kind === 'retry'
          ? `Retry failed jobs in ${systemAction.queueName}`
          : systemAction.kind === 'clean'
            ? `Clear failed jobs in ${systemAction.queueName}`
            : `Manual ${systemAction.label}`,
      );
    }
  }, [systemAction]);

  const handleSystemActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!systemAction || actionReason.trim().length < 3) return;
    const reason = actionReason.trim();

    if (systemAction.kind === 'retry') {
      await retryMutation.mutateAsync({ queueName: systemAction.queueName, reason });
    } else if (systemAction.kind === 'clean') {
      await cleanMutation.mutateAsync({ queueName: systemAction.queueName, reason });
    } else {
      await scanMutation.mutateAsync({ scanType: systemAction.scanType, reason });
    }
    setSystemAction(null);
  };

  const health = healthQuery.data;
  const isBusy = retryMutation.isPending || cleanMutation.isPending || scanMutation.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health & Audit Log"
        description="Live infrastructure diagnostics (PostgreSQL, Redis, Meilisearch, BullMQ), maintenance actions, and immutable founder audit history."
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

          {/* Maintenance & On-Demand Scans */}
          <Card className="rounded-2xl border-border/80">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Maintenance & Background Scans</CardTitle>
              <CardDescription className="text-xs">
                Trigger scheduled jobs or re-sync Meilisearch across all pharmacies on demand. Every
                run is recorded in the Founder Audit Log.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                onClick={() =>
                  setSystemAction({
                    kind: 'scan',
                    scanType: 'search-sync',
                    label: 'Meilisearch Re-sync',
                  })
                }
              >
                <RefreshCw className="size-3.5" />
                Re-sync Meilisearch
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                onClick={() =>
                  setSystemAction({
                    kind: 'scan',
                    scanType: 'low-stock',
                    label: 'Low-Stock Scan',
                  })
                }
              >
                <Play className="size-3.5" />
                Run Low-Stock Scan
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                onClick={() =>
                  setSystemAction({
                    kind: 'scan',
                    scanType: 'expiry',
                    label: 'Batch Expiry Scan',
                  })
                }
              >
                <Play className="size-3.5" />
                Run Expiry Scan
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                onClick={() =>
                  setSystemAction({
                    kind: 'scan',
                    scanType: 'anomalies',
                    label: 'Anomaly Scan',
                  })
                }
              >
                <Play className="size-3.5" />
                Run Anomaly Scan
              </Button>
            </CardContent>
          </Card>

          {health && health.queues.length > 0 && (
            <Card className="rounded-2xl border-border/80 overflow-hidden">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Background Queues (BullMQ)</CardTitle>
                <CardDescription className="text-xs">
                  Scheduled low-stock, expiry, anomaly scans, and outbound notification jobs.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Queue</TableHead>
                        <TableHead className="text-right">Waiting</TableHead>
                        <TableHead className="text-right">Active</TableHead>
                        <TableHead className="text-right">Delayed</TableHead>
                        <TableHead className="text-right">Completed</TableHead>
                        <TableHead className="text-right">Failed</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {health.queues.map((q) => (
                        <TableRow key={q.name}>
                          <TableCell className="font-mono text-xs font-medium">
                            <div className="flex items-center gap-2">
                              <span>{q.name}</span>
                              {!q.available && (
                                <StatusBadge variant="warning" label="Unavailable" size="xs" />
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {q.available ? q.waiting : '—'}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {q.available ? q.active : '—'}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {q.available ? q.delayed : '—'}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums text-success">
                            {q.available ? q.completed : '—'}
                          </TableCell>
                          <TableCell
                            className={`text-right text-xs tabular-nums ${
                              q.available && q.failed > 0
                                ? 'text-destructive font-semibold'
                                : 'text-muted-foreground'
                            }`}
                          >
                            {q.available ? q.failed : '—'}
                          </TableCell>
                          <TableCell className="text-right">
                            {q.available && q.failed > 0 ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs gap-1"
                                  onClick={() =>
                                    setSystemAction({ kind: 'retry', queueName: q.name })
                                  }
                                >
                                  <RotateCcw className="size-3" />
                                  Retry
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                                  onClick={() =>
                                    setSystemAction({ kind: 'clean', queueName: q.name })
                                  }
                                >
                                  <Trash2 className="size-3" />
                                  Clear
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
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
              Every subscription renewal, trial extension, status override, user support, and system
              maintenance action.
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
              <SelectItem value="SYSTEM_RETRY_FAILED_JOBS">Retried Failed Jobs</SelectItem>
              <SelectItem value="SYSTEM_CLEAN_FAILED_JOBS">Cleared Failed Jobs</SelectItem>
              <SelectItem value="SYSTEM_TRIGGER_SCAN">Triggered System Scan</SelectItem>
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
                      <TableHead>Timestamp</TableHead>
                      <TableHead className="text-right">Details</TableHead>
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
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {formatAdminDateTime(log.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs"
                            onClick={() => setSelectedAudit(log)}
                          >
                            Metadata
                          </Button>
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
                      aria-label="Previous page"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2"
                      aria-label="Next page"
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

      {/* System Action Confirmation Dialog */}
      <Dialog
        open={Boolean(systemAction)}
        onOpenChange={(open) => !open && setSystemAction(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {systemAction?.kind === 'retry'
                ? `Retry Failed Jobs (${systemAction.queueName})`
                : systemAction?.kind === 'clean'
                  ? `Clear Failed Jobs (${systemAction.queueName})`
                  : systemAction?.label || 'System Maintenance'}
            </DialogTitle>
            <DialogDescription>
              {systemAction?.kind === 'clean'
                ? 'This removes failed job records from the BullMQ failed set. Only do this if you no longer need to retry them.'
                : 'This runs on the live infrastructure and records an entry in the Founder Audit Log.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSystemActionSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="system-action-reason">Audit Reason (required)</Label>
              <Textarea
                id="system-action-reason"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                rows={3}
                required
                minLength={3}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSystemAction(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={systemAction?.kind === 'clean' ? 'destructive' : 'default'}
                disabled={isBusy || actionReason.trim().length < 3}
              >
                {isBusy ? 'Running...' : 'Confirm'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Audit Log Metadata Modal */}
      <Dialog open={Boolean(selectedAudit)} onOpenChange={(open) => !open && setSelectedAudit(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm">
              {selectedAudit ? formatAuditAction(selectedAudit.action) : 'Audit Entry'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {selectedAudit?.actorEmail} • {formatAdminDateTime(selectedAudit?.createdAt)}
            </DialogDescription>
          </DialogHeader>
          <div className="text-xs">
            <span className="font-medium text-foreground">Reason:</span> {selectedAudit?.reason}
          </div>
          <pre className="max-h-80 overflow-auto rounded-xl bg-muted/60 border border-border/70 p-3 text-[11px] font-mono">
            {JSON.stringify(selectedAudit?.metadata ?? {}, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
