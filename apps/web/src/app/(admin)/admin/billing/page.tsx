'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, CreditCard, Search, Webhook } from 'lucide-react';
import type { AdminWebhookEventSummary } from '@dispenco/types';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { useAdminInvoices, useAdminWebhooks } from '@/features/admin/hooks/use-admin';
import { useDebouncedValue } from '@/features/admin/hooks/use-debounced-value';
import {
  formatAdminDate,
  formatAdminDateTime,
  InvoiceStatusBadge,
} from '@/features/admin/components/admin-status-badge';

export default function AdminBillingPage() {
  const [invSearch, setInvSearch] = useState('');
  const debouncedInvSearch = useDebouncedValue(invSearch.trim(), 300);
  const [invStatus, setInvStatus] = useState<string>('ALL');
  const [invPage, setInvPage] = useState(1);

  const [onlyErrors, setOnlyErrors] = useState(false);
  const [whPage, setWhPage] = useState(1);
  const [selectedWebhook, setSelectedWebhook] = useState<AdminWebhookEventSummary | null>(null);

  const invoicesQuery = useAdminInvoices({
    page: invPage,
    limit: 20,
    search: debouncedInvSearch || undefined,
    status:
      invStatus === 'ALL'
        ? undefined
        : (invStatus as 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED'),
  });

  const isInvSearchSettling = invSearch.trim() !== debouncedInvSearch;

  useEffect(() => {
    if (invoicesQuery.data && invPage > invoicesQuery.data.meta.totalPages) {
      setInvPage(Math.max(1, invoicesQuery.data.meta.totalPages));
    }
  }, [invoicesQuery.data, invPage]);

  const webhooksQuery = useAdminWebhooks({
    page: whPage,
    limit: 20,
    onlyErrors,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing & Webhooks"
        description="Inspect subscription invoices across all pharmacies and debug Safepay webhook events."
        icon={CreditCard}
      />

      <Tabs defaultValue="invoices" className="space-y-4">
        <TabsList>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="webhooks">Safepay Webhooks</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices" className="space-y-4">
          <Card className="rounded-2xl border-border/80">
            <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Search invoice #, pharmacy name, payment ref, or tracker ID..."
                  value={invSearch}
                  onChange={(e) => {
                    setInvSearch(e.target.value);
                    setInvPage(1);
                  }}
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Select
                value={invStatus}
                onValueChange={(val) => {
                  setInvStatus(val);
                  setInvPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-40 h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="PAID">Paid</SelectItem>
                  <SelectItem value="PENDING">Pending</SelectItem>
                  <SelectItem value="FAILED">Failed</SelectItem>
                  <SelectItem value="EXPIRED">Expired</SelectItem>
                  <SelectItem value="REFUNDED">Refunded</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/80 overflow-hidden">
            {invoicesQuery.isError ? (
              <ErrorState
                onRetry={() => void invoicesQuery.refetch()}
                isRetrying={invoicesQuery.isFetching}
              />
            ) : invoicesQuery.isLoading ? (
              <div className="p-4">
                <TableSkeleton rows={6} columns={6} />
              </div>
            ) : !invoicesQuery.data?.items.length ? (
              <EmptyState icon={CreditCard} title="No Invoices Found" />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Pharmacy</TableHead>
                        <TableHead>Provider & Ref</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Period</TableHead>
                        <TableHead className="text-right">Paid / Created</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoicesQuery.data.items.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="font-mono text-xs font-medium">
                            {inv.invoiceNumber}
                          </TableCell>
                          <TableCell>
                            <Link
                              href={`/admin/tenants/${inv.tenantId}`}
                              className="text-xs font-medium hover:text-primary"
                            >
                              {inv.tenantName}
                            </Link>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{inv.provider}</div>
                            {(inv.providerPaymentRef || inv.providerTrackerId) && (
                              <div className="text-[11px] text-muted-foreground font-mono">
                                {inv.providerPaymentRef || inv.providerTrackerId}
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
                            {formatAdminDateTime(inv.paidAt || inv.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {invoicesQuery.data.meta.totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-border/70 text-xs text-muted-foreground">
                    <span>
                      Page {invoicesQuery.data.meta.page} of {invoicesQuery.data.meta.totalPages} (
                      {invoicesQuery.data.meta.total} invoices)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        aria-label="Previous page"
                        disabled={isInvSearchSettling || invPage <= 1}
                        onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        aria-label="Next page"
                        disabled={
                          isInvSearchSettling || invPage >= invoicesQuery.data.meta.totalPages
                        }
                        onClick={() => setInvPage((p) => p + 1)}
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="webhooks" className="space-y-4">
          <Card className="rounded-2xl border-border/80">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Switch
                  id="only-webhook-errors"
                  checked={onlyErrors}
                  onCheckedChange={(checked) => {
                    setOnlyErrors(checked);
                    setWhPage(1);
                  }}
                />
                <Label htmlFor="only-webhook-errors" className="text-xs font-medium cursor-pointer">
                  Show failed webhooks only
                </Label>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => void webhooksQuery.refetch()}
              >
                Refresh
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/80 overflow-hidden">
            {webhooksQuery.isError ? (
              <ErrorState
                onRetry={() => void webhooksQuery.refetch()}
                isRetrying={webhooksQuery.isFetching}
              />
            ) : webhooksQuery.isLoading ? (
              <div className="p-4">
                <TableSkeleton rows={6} columns={5} />
              </div>
            ) : !webhooksQuery.data?.items.length ? (
              <EmptyState
                icon={Webhook}
                title="No Webhook Events"
                description={
                  onlyErrors
                    ? 'No failed Safepay webhook events recorded.'
                    : 'Safepay billing webhook deliveries will appear here.'
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Event ID</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Result</TableHead>
                        <TableHead>Received</TableHead>
                        <TableHead className="text-right">Payload</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {webhooksQuery.data.items.map((ev) => (
                        <TableRow key={ev.id}>
                          <TableCell className="font-mono text-xs">{ev.id}</TableCell>
                          <TableCell className="text-xs font-medium">{ev.type}</TableCell>
                          <TableCell>
                            {ev.error ? (
                              <StatusBadge variant="destructive" label="Error" />
                            ) : ev.processedAt ? (
                              <StatusBadge variant="success" label="Processed" />
                            ) : (
                              <StatusBadge variant="warning" label="Pending" />
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {formatAdminDateTime(ev.receivedAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() => setSelectedWebhook(ev)}
                            >
                              View JSON
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {webhooksQuery.data.meta.totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-border/70 text-xs text-muted-foreground">
                    <span>
                      Page {webhooksQuery.data.meta.page} of {webhooksQuery.data.meta.totalPages}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        aria-label="Previous page"
                        disabled={whPage <= 1}
                        onClick={() => setWhPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        aria-label="Next page"
                        disabled={whPage >= webhooksQuery.data.meta.totalPages}
                        onClick={() => setWhPage((p) => p + 1)}
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(selectedWebhook)} onOpenChange={(open) => !open && setSelectedWebhook(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm">Webhook {selectedWebhook?.id}</DialogTitle>
            <DialogDescription className="text-xs">
              {selectedWebhook?.provider} • {selectedWebhook?.type} • Received{' '}
              {formatAdminDateTime(selectedWebhook?.receivedAt)}
            </DialogDescription>
          </DialogHeader>
          {selectedWebhook?.error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <strong>Error:</strong> {selectedWebhook.error}
            </div>
          )}
          <pre className="max-h-96 overflow-auto rounded-xl bg-muted/60 border border-border/70 p-3 text-[11px] font-mono">
            {JSON.stringify(selectedWebhook?.payload ?? {}, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
