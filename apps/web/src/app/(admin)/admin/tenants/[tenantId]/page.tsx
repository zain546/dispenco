'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CreditCard,
  KeyRound,
  Package,
  ShoppingCart,
  Store,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { STARTER_PLAN, type PlatformAuditLogEntry } from '@dispenco/types';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/context/auth-context';
import { useAdminTenantDetail } from '@/features/admin/hooks/use-admin';
import {
  formatAdminDate,
  formatAdminDateTime,
  formatAuditAction,
  InvoiceStatusBadge,
  SubscriptionStatusBadge,
} from '@/features/admin/components/admin-status-badge';
import {
  ExtendTrialDialog,
  RenewSubscriptionDialog,
  UpdateSubscriptionStatusDialog,
} from '@/features/admin/components/subscription-action-dialogs';
import {
  UserActionDialog,
  type UserActionTarget,
} from '@/features/admin/components/user-action-dialog';

export default function AdminTenantDetailPage() {
  const params = useParams<{ tenantId: string }>();
  const tenantId = params?.tenantId ?? '';
  const { user: currentUser } = useAuth();
  const { data, isLoading, isError, refetch, isFetching } = useAdminTenantDetail(tenantId);

  const [extendOpen, setExtendOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [userAction, setUserAction] = useState<UserActionTarget | null>(null);
  const [selectedAudit, setSelectedAudit] = useState<PlatformAuditLogEntry | null>(null);

  if (isError) {
    return (
      <ErrorState
        title="Unable to Load Tenant"
        description="The pharmacy record could not be loaded."
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild className="h-8 text-xs px-2">
          <Link href="/admin/tenants">
            <ArrowLeft className="size-3.5 mr-1" />
            All Tenants
          </Link>
        </Button>
      </div>

      {isLoading || !data ? (
        <div className="space-y-4">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
        </div>
      ) : (
        <>
          <PageHeader
            title={data.name}
            description={`Tenant ID: ${data.id} • Joined ${formatAdminDate(data.createdAt)}`}
            icon={Building2}
            badge={
              data.subscription ? (
                <SubscriptionStatusBadge
                  status={data.subscription.effectiveStatus}
                  daysRemaining={data.subscription.daysRemaining}
                />
              ) : undefined
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={data.subscription?.effectiveStatus === 'ACTIVE'}
                  title={
                    data.subscription?.effectiveStatus === 'ACTIVE'
                      ? 'Paid subscriptions cannot be converted back to a trial; use Renew / Activate instead'
                      : undefined
                  }
                  onClick={() => setExtendOpen(true)}
                >
                  Extend Trial
                </Button>
                <Button size="sm" className="h-8 text-xs" onClick={() => setRenewOpen(true)}>
                  Renew / Activate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs"
                  disabled={!data.subscription}
                  title={
                    !data.subscription
                      ? 'Subscription record has not been provisioned yet'
                      : undefined
                  }
                  onClick={() => setStatusOpen(true)}
                >
                  Change Status
                </Button>
              </div>
            }
          />

          {/* Usage KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="30-Day POS Volume"
              value={`${STARTER_PLAN.currency} ${Math.round(data.usage.salesLast30dRevenuePkr).toLocaleString('en-PK')}`}
              caption={`${data.usage.salesLast30dCount} sales (30d) • ${data.usage.salesTotal} lifetime`}
              icon={ShoppingCart}
            />
            <StatCard
              label="Catalog & Batches"
              value={data.usage.products.toLocaleString()}
              caption={`${data.usage.batches.toLocaleString()} batches • ${data.usage.customers.toLocaleString()} customers`}
              icon={Package}
            />
            <StatCard
              label="Stores & Team"
              value={
                <span className="inline-flex items-baseline gap-2.5 flex-wrap">
                  <span>
                    {data.usage.stores.toLocaleString()}{' '}
                    <span className="text-xs font-normal tracking-normal text-muted-foreground">
                      {data.usage.stores === 1 ? 'store' : 'stores'}
                    </span>
                  </span>
                  <span className="text-muted-foreground/40 text-lg font-normal">·</span>
                  <span>
                    {data.usage.users.toLocaleString()}{' '}
                    <span className="text-xs font-normal tracking-normal text-muted-foreground">
                      {data.usage.users === 1 ? 'user' : 'users'}
                    </span>
                  </span>
                </span>
              }
              caption={`Last sale: ${formatAdminDate(data.usage.lastSaleAt)}`}
              icon={Store}
            />
            <StatCard
              label="Subscription Window"
              value={
                data.subscription
                  ? `${data.subscription.daysRemaining}d left`
                  : 'Auto-provision'
              }
              caption={
                data.subscription
                  ? `${data.subscription.planName} • Expires ${formatAdminDate(data.subscription.expiresAt)}`
                  : undefined
              }
              icon={CalendarClock}
              variant={
                data.subscription?.isExpired
                  ? 'destructive'
                  : data.subscription && data.subscription.daysRemaining <= 7
                    ? 'warning'
                    : 'success'
              }
            />
          </div>

          {/* Subscription Details Card */}
          {data.subscription && (
            <Card className="rounded-2xl border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <CreditCard className="size-4 text-primary" />
                  Subscription Details
                </CardTitle>
                <CardDescription className="text-xs">
                  Plan: {data.subscription.planName} ({data.subscription.planCode}) —{' '}
                  {STARTER_PLAN.currency} {data.subscription.pricePkr.toLocaleString('en-PK')}/mo
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <div className="text-muted-foreground">Effective Status</div>
                  <div className="mt-1">
                    <SubscriptionStatusBadge
                      status={data.subscription.effectiveStatus}
                      daysRemaining={data.subscription.daysRemaining}
                    />
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Trial Ends</div>
                  <div className="font-medium mt-1 tabular-nums">
                    {formatAdminDateTime(data.subscription.trialEndsAt)}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Current Period Start</div>
                  <div className="font-medium mt-1 tabular-nums">
                    {formatAdminDateTime(data.subscription.currentPeriodStart)}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Current Period End</div>
                  <div className="font-medium mt-1 tabular-nums">
                    {formatAdminDateTime(data.subscription.currentPeriodEnd)}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Tabbed Inspector */}
          <Tabs defaultValue="users" className="space-y-4">
            <TabsList>
              <TabsTrigger value="users">Users ({data.users.length})</TabsTrigger>
              <TabsTrigger value="stores">Stores ({data.stores.length})</TabsTrigger>
              <TabsTrigger value="invoices">Invoices ({data.invoices.length})</TabsTrigger>
              <TabsTrigger value="audit">Admin Audit ({data.auditLogs.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="users">
              <Card className="rounded-2xl border-border/80 overflow-hidden">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Email & Phone</TableHead>
                        <TableHead>Roles</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead className="text-right">Support Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.users.map((u) => {
                        const isSelf = currentUser?.id === u.id;
                        return (
                          <TableRow key={u.id}>
                            <TableCell className="font-medium">
                              {u.name}
                              {u.isPlatformAdmin && (
                                <Badge variant="secondary" className="ml-2 text-[10px]">
                                  Admin
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              <div>{u.email}</div>
                              {u.phone && <div>{u.phone}</div>}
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
                                  onClick={() =>
                                    setUserAction({
                                      user: {
                                        id: u.id,
                                        name: u.name,
                                        email: u.email,
                                        tenantName: data.name,
                                      },
                                      mode: 'revoke',
                                    })
                                  }
                                >
                                  <KeyRound className="size-3" />
                                  Revoke
                                </Button>
                                {u.isActive ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={isSelf}
                                    className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                                    onClick={() =>
                                      setUserAction({
                                        user: {
                                          id: u.id,
                                          name: u.name,
                                          email: u.email,
                                          tenantName: data.name,
                                        },
                                        mode: 'deactivate',
                                      })
                                    }
                                  >
                                    <UserX className="size-3" />
                                    Deactivate
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 text-xs text-success hover:text-success hover:bg-success/10 gap-1"
                                    onClick={() =>
                                      setUserAction({
                                        user: {
                                          id: u.id,
                                          name: u.name,
                                          email: u.email,
                                          tenantName: data.name,
                                        },
                                        mode: 'activate',
                                      })
                                    }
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
              </Card>
            </TabsContent>

            <TabsContent value="stores">
              <Card className="rounded-2xl border-border/80 overflow-hidden">
                {!data.stores.length ? (
                  <EmptyState icon={Store} title="No Stores Created" />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Store Name</TableHead>
                        <TableHead>Address</TableHead>
                        <TableHead>Currency</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Created</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.stores.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {s.address || '—'}
                          </TableCell>
                          <TableCell className="text-xs">{s.currency}</TableCell>
                          <TableCell>
                            <StatusBadge
                              variant={s.isActive ? 'success' : 'neutral'}
                              label={s.isActive ? 'Active' : 'Inactive'}
                            />
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                            {formatAdminDate(s.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>

            <TabsContent value="invoices">
              <Card className="rounded-2xl border-border/80 overflow-hidden">
                {!data.invoices.length ? (
                  <EmptyState
                    icon={CreditCard}
                    title="No Invoices Yet"
                    description="Paid Safepay or manual renewal invoices will appear here."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Provider & Ref</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Period</TableHead>
                        <TableHead className="text-right">Paid At</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.invoices.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="font-mono text-xs font-medium">
                            {inv.invoiceNumber}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{inv.provider}</div>
                            {inv.providerPaymentRef && (
                              <div className="text-[11px] text-muted-foreground font-mono">
                                {inv.providerPaymentRef}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-semibold tabular-nums">
                            {inv.currency} {inv.amountPkr.toLocaleString('en-PK')}
                          </TableCell>
                          <TableCell>
                            <InvoiceStatusBadge status={inv.status} />
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {formatAdminDate(inv.periodStart)} → {formatAdminDate(inv.periodEnd)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                            {formatAdminDateTime(inv.paidAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>

            <TabsContent value="audit">
              <Card className="rounded-2xl border-border/80 overflow-hidden">
                {!data.auditLogs.length ? (
                  <EmptyState
                    icon={Users}
                    title="No Admin Actions Yet"
                    description="Every subscription or user change made by a founder is recorded here."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Action</TableHead>
                        <TableHead>Actor</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead>Timestamp</TableHead>
                        <TableHead className="text-right">Details</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.auditLogs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs font-medium">
                            {formatAuditAction(log.action)}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {log.actorEmail}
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
                )}
              </Card>
            </TabsContent>
          </Tabs>

          <ExtendTrialDialog
            open={extendOpen}
            onOpenChange={setExtendOpen}
            tenantId={data.id}
            tenantName={data.name}
          />
          <RenewSubscriptionDialog
            open={renewOpen}
            onOpenChange={setRenewOpen}
            tenantId={data.id}
            tenantName={data.name}
            defaultPricePkr={data.subscription?.pricePkr}
          />
          {data.subscription && (
            <UpdateSubscriptionStatusDialog
              open={statusOpen}
              onOpenChange={setStatusOpen}
              tenantId={data.id}
              tenantName={data.name}
              currentStatus={data.subscription.effectiveStatus}
            />
          )}
          <UserActionDialog target={userAction} onClose={() => setUserAction(null)} />

          <Dialog
            open={Boolean(selectedAudit)}
            onOpenChange={(open) => !open && setSelectedAudit(null)}
          >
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
                <span className="font-medium text-foreground">Reason:</span>{' '}
                {selectedAudit?.reason}
              </div>
              <pre className="max-h-80 overflow-auto rounded-xl bg-muted/60 border border-border/70 p-3 text-[11px] font-mono">
                {JSON.stringify(selectedAudit?.metadata ?? {}, null, 2)}
              </pre>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
