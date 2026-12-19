'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CreditCard,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminOverview } from '@/features/admin/hooks/use-admin';
import {
  buildWhatsAppLink,
  formatAdminDate,
  SubscriptionStatusBadge,
} from '@/features/admin/components/admin-status-badge';
import {
  ExtendTrialDialog,
  RenewSubscriptionDialog,
} from '@/features/admin/components/subscription-action-dialogs';

export default function AdminOverviewPage() {
  const { data, isLoading, isError, refetch, isFetching } = useAdminOverview();
  const [extendTarget, setExtendTarget] = useState<{ id: string; name: string } | null>(null);
  const [renewTarget, setRenewTarget] = useState<{ id: string; name: string } | null>(null);

  if (isError) {
    return (
      <ErrorState
        title="Unable to Load Platform Overview"
        description="Make sure your founder account is authorized and the API server is reachable."
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  }

  const fmtPkr = (amount: number) =>
    `${STARTER_PLAN.currency} ${Math.round(amount).toLocaleString('en-PK')}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Overview"
        description="Real-time view of Dispenco pharmacies, subscriptions, revenue, and trials expiring soon."
        icon={ShieldCheck}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button size="sm" asChild className="h-8 text-xs">
              <Link href="/admin/tenants">Manage Tenants</Link>
            </Button>
          </div>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Estimated MRR"
          value={data ? fmtPkr(data.revenue.estimatedMrrPkr) : '—'}
          caption={
            data
              ? `${data.subscriptions.active} active paid • ${fmtPkr(data.revenue.paidLast30dPkr)} collected (30d)`
              : undefined
          }
          icon={TrendingUp}
          variant="success"
          isLoading={isLoading}
          isSensitive
        />
        <StatCard
          label="Pharmacies (Tenants)"
          value={data ? data.counts.tenants.toLocaleString() : '—'}
          caption={
            data
              ? `+${data.counts.newSignups7d} last 7d • +${data.counts.newSignups30d} last 30d`
              : undefined
          }
          icon={Building2}
          isLoading={isLoading}
        />
        <StatCard
          label="Active Trials"
          value={data ? data.subscriptions.trialing.toLocaleString() : '—'}
          caption={
            data
              ? `${data.subscriptions.expiringSoon7d} expiring in 7d • ${data.subscriptions.expired} expired`
              : undefined
          }
          icon={CalendarClock}
          variant={data && data.subscriptions.expiringSoon7d > 0 ? 'warning' : 'default'}
          isLoading={isLoading}
        />
        <StatCard
          label="Active Stores & Users"
          value={
            data ? (
              <span className="inline-flex items-baseline gap-2.5 flex-wrap">
                <span>
                  {data.counts.activeStores.toLocaleString()}{' '}
                  <span className="text-xs font-normal tracking-normal text-muted-foreground">
                    {data.counts.activeStores === 1 ? 'store' : 'stores'}
                  </span>
                </span>
                <span className="text-muted-foreground/40 text-lg font-normal">·</span>
                <span>
                  {data.counts.activeUsers.toLocaleString()}{' '}
                  <span className="text-xs font-normal tracking-normal text-muted-foreground">
                    {data.counts.activeUsers === 1 ? 'user' : 'users'}
                  </span>
                </span>
              </span>
            ) : (
              '—'
            )
          }
          caption={
            data
              ? `${data.counts.stores} total stores • ${data.counts.users} total users`
              : undefined
          }
          icon={Store}
          isLoading={isLoading}
        />
      </div>

      {/* Secondary Alert Strip if failed webhooks exist */}
      {data && data.counts.failedWebhooks7d > 0 && (
        <Card className="border-destructive/30 bg-destructive/5 rounded-2xl">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="size-5 text-destructive shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-foreground">
                  {data.counts.failedWebhooks7d} Safepay webhook failure(s) in the last 7 days
                </p>
                <p className="text-muted-foreground">
                  Review webhook logs to ensure no pharmacy paid without automatic activation.
                </p>
              </div>
            </div>
            <Button size="sm" variant="outline" asChild className="h-8 text-xs shrink-0">
              <Link href="/admin/billing">Inspect Webhooks</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Expiring Soon Watchlist */}
      <Card className="rounded-2xl border-border/80">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">Expiring Within 7 Days</CardTitle>
            <CardDescription className="text-xs">
              Follow up on WhatsApp or renew directly before these pharmacies drop into read-only mode.
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild className="text-xs h-8">
            <Link href="/admin/tenants?status=EXPIRING_SOON">View all</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !data?.expiringSoon.length ? (
            <EmptyState
              icon={CalendarClock}
              title="No Subscriptions Expiring Soon"
              description="No active trials or paid plans are set to expire in the next 7 days."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pharmacy</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="text-right">Quick Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.expiringSoon.map((item) => {
                    const waLink = buildWhatsAppLink(
                      item.ownerPhone,
                      `Assalam o Alaikum ${item.ownerName || ''}, this is Dispenco support. Your subscription for ${item.tenantName} expires in ${item.daysRemaining} day(s). Let us know if you need help renewing!`,
                    );
                    return (
                      <TableRow key={item.tenantId}>
                        <TableCell>
                          <Link
                            href={`/admin/tenants/${item.tenantId}`}
                            className="font-medium text-foreground hover:text-primary transition-colors"
                          >
                            {item.tenantName}
                          </Link>
                          <div className="text-[11px] text-muted-foreground">
                            {item.storeCount} store{item.storeCount === 1 ? '' : 's'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium">{item.ownerName || '—'}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {item.ownerEmail || '—'}
                            {item.ownerPhone ? ` • ${item.ownerPhone}` : ''}
                          </div>
                        </TableCell>
                        <TableCell>
                          <SubscriptionStatusBadge
                            status={item.effectiveStatus}
                            daysRemaining={item.daysRemaining}
                          />
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {formatAdminDate(item.expiresAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {waLink && (
                              <Button
                                size="sm"
                                variant="ghost"
                                asChild
                                className="h-7 px-2 text-xs text-success hover:text-success"
                              >
                                <a href={waLink} target="_blank" rel="noopener noreferrer">
                                  <MessageCircle className="size-3.5 mr-1" />
                                  WhatsApp
                                </a>
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() =>
                                setExtendTarget({ id: item.tenantId, name: item.tenantName })
                              }
                            >
                              Extend Trial
                            </Button>
                            <Button
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() =>
                                setRenewTarget({ id: item.tenantId, name: item.tenantName })
                              }
                            >
                              Renew
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Signups + Revenue Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 rounded-2xl border-border/80">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Recent Signups</CardTitle>
              <CardDescription className="text-xs">Newest pharmacies onboarded on Dispenco.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="text-xs h-8">
              <Link href="/admin/tenants">All tenants</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6 space-y-2.5">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : !data?.recentSignups.length ? (
              <EmptyState icon={Users} title="No Pharmacies Yet" />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pharmacy</TableHead>
                      <TableHead>Owner</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Signed Up</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentSignups.map((item) => (
                      <TableRow key={item.tenantId}>
                        <TableCell>
                          <Link
                            href={`/admin/tenants/${item.tenantId}`}
                            className="font-medium hover:text-primary inline-flex items-center gap-1"
                          >
                            <span>{item.tenantName}</span>
                            <ExternalLink className="size-3 opacity-50" />
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.ownerEmail || item.ownerName || '—'}
                        </TableCell>
                        <TableCell>
                          <SubscriptionStatusBadge status={item.effectiveStatus} />
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                          {formatAdminDate(item.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CreditCard className="size-4 text-primary" />
              Subscription Breakdown
            </CardTitle>
            <CardDescription className="text-xs">Live effective plan states across all tenants.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {isLoading || !data ? (
              <div className="space-y-2.5">
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-7 w-full" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                  <span className="text-muted-foreground">Active Paid</span>
                  <span className="font-semibold text-success tabular-nums">
                    {data.subscriptions.active}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                  <span className="text-muted-foreground">Active Free Trials</span>
                  <span className="font-semibold text-primary tabular-nums">
                    {data.subscriptions.trialing}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                  <span className="text-muted-foreground">Expired (Read-Only)</span>
                  <span className="font-semibold text-destructive tabular-nums">
                    {data.subscriptions.expired}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                  <span className="text-muted-foreground">Past Due / Canceled</span>
                  <span className="font-semibold tabular-nums">
                    {data.subscriptions.pastDue + data.subscriptions.canceled}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-muted-foreground">All-Time Paid Revenue</span>
                  <span className="font-bold text-foreground tabular-nums">
                    {fmtPkr(data.revenue.paidAllTimePkr)}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Across {data.revenue.paidInvoicesCount} paid invoice
                  {data.revenue.paidInvoicesCount === 1 ? '' : 's'}.
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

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
        />
      )}
    </div>
  );
}
