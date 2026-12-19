'use client';

import React, { useEffect, useState } from 'react';
import { STARTER_PLAN } from '@dispenco/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useExtendTrial,
  useRenewSubscription,
  useUpdateSubscriptionStatus,
} from '../hooks/use-admin';

interface ExtendTrialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  tenantName: string;
}

export function ExtendTrialDialog({
  open,
  onOpenChange,
  tenantId,
  tenantName,
}: ExtendTrialDialogProps) {
  const [days, setDays] = useState('14');
  const [reason, setReason] = useState('');
  const mutation = useExtendTrial();

  useEffect(() => {
    if (open) {
      setDays('14');
      setReason('');
    }
  }, [open, tenantId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDays = Number(days);
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365) return;
    if (reason.trim().length < 3) return;

    await mutation.mutateAsync({
      tenantId,
      payload: { days: parsedDays, reason: reason.trim() },
    });
    setReason('');
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (mutation.isPending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Extend Free Trial</DialogTitle>
          <DialogDescription>
            Extend trial access for <span className="font-medium text-foreground">{tenantName}</span>.
            The extension adds onto the current trial end date (or today if already expired).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="extend-days">Additional Days</Label>
            <div className="flex items-center gap-2">
              {[7, 14, 30].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={days === String(preset) ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() => setDays(String(preset))}
                >
                  +{preset}d
                </Button>
              ))}
              <Input
                id="extend-days"
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="h-8 w-24 text-xs"
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="extend-reason">Audit Reason (required)</Label>
            <Textarea
              id="extend-reason"
              placeholder="e.g. Onboarding assistance requested via WhatsApp"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              required
              minLength={3}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending || reason.trim().length < 3}
            >
              {mutation.isPending ? 'Extending...' : `Extend +${days || 0} Days`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface RenewSubscriptionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  tenantName: string;
  defaultPricePkr?: number;
}

export function RenewSubscriptionDialog({
  open,
  onOpenChange,
  tenantId,
  tenantName,
  defaultPricePkr = STARTER_PLAN.monthlyPkr,
}: RenewSubscriptionDialogProps) {
  const [days, setDays] = useState('30');
  const [recordManualInvoice, setRecordManualInvoice] = useState(true);
  const [amountPkr, setAmountPkr] = useState(String(defaultPricePkr));
  const [paymentRef, setPaymentRef] = useState('');
  const [reason, setReason] = useState('');
  const mutation = useRenewSubscription();

  useEffect(() => {
    if (open) {
      setDays('30');
      setRecordManualInvoice(true);
      setAmountPkr(String(defaultPricePkr));
      setPaymentRef('');
      setReason('');
    }
  }, [open, tenantId, defaultPricePkr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDays = Number(days);
    const parsedAmount = Number(amountPkr);
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365) return;
    if (reason.trim().length < 3) return;

    await mutation.mutateAsync({
      tenantId,
      payload: {
        days: parsedDays,
        recordManualInvoice,
        ...(recordManualInvoice && !Number.isNaN(parsedAmount)
          ? { amountPkr: parsedAmount }
          : {}),
        ...(paymentRef.trim() ? { paymentRef: paymentRef.trim() } : {}),
        reason: reason.trim(),
      },
    });
    setPaymentRef('');
    setReason('');
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (mutation.isPending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Renew / Activate Subscription</DialogTitle>
          <DialogDescription>
            Activate paid access for <span className="font-medium text-foreground">{tenantName}</span>{' '}
            and invalidate their cached subscription status immediately.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="renew-days">Billing Period (Days)</Label>
            <div className="flex items-center gap-2">
              {[30, 90, 365].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={days === String(preset) ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() => {
                    setDays(String(preset));
                    const months = Math.max(1, Math.round(preset / 30));
                    setAmountPkr(String(defaultPricePkr * months));
                  }}
                >
                  {preset === 30 ? '1 mo' : preset === 90 ? '3 mo' : '1 yr'}
                </Button>
              ))}
              <Input
                id="renew-days"
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="h-8 w-24 text-xs"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/30 p-3">
            <div className="space-y-0.5 pr-3">
              <Label htmlFor="record-manual-invoice" className="text-xs font-medium">
                Record Paid Manual Invoice
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Logs a PAID invoice (JazzCash, EasyPaisa, Bank Transfer, or Cash).
              </p>
            </div>
            <Switch
              id="record-manual-invoice"
              checked={recordManualInvoice}
              onCheckedChange={setRecordManualInvoice}
            />
          </div>

          {recordManualInvoice && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="renew-amount" className="text-xs">
                  Amount ({STARTER_PLAN.currency})
                </Label>
                <Input
                  id="renew-amount"
                  type="number"
                  min={0}
                  step="1"
                  value={amountPkr}
                  onChange={(e) => setAmountPkr(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="renew-ref" className="text-xs">
                  Payment Ref (optional)
                </Label>
                <Input
                  id="renew-ref"
                  placeholder="JazzCash / IBFT TID"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="renew-reason">Audit Reason (required)</Label>
            <Textarea
              id="renew-reason"
              placeholder={`e.g. Received ${STARTER_PLAN.currency} ${defaultPricePkr.toLocaleString('en-PK')} via EasyPaisa from owner`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              required
              minLength={3}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending || reason.trim().length < 3}
            >
              {mutation.isPending ? 'Renewing...' : `Renew for ${days || 0} Days`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface UpdateSubscriptionStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  tenantName: string;
  currentStatus: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'EXPIRED' | 'CANCELED';
}

export function UpdateSubscriptionStatusDialog({
  open,
  onOpenChange,
  tenantId,
  tenantName,
  currentStatus,
}: UpdateSubscriptionStatusDialogProps) {
  const [status, setStatus] = useState<'ACTIVE' | 'PAST_DUE' | 'EXPIRED' | 'CANCELED'>(
    currentStatus === 'TRIALING' ? 'CANCELED' : currentStatus,
  );
  const [reason, setReason] = useState('');
  const mutation = useUpdateSubscriptionStatus();

  useEffect(() => {
    if (open) {
      setStatus(currentStatus === 'TRIALING' ? 'CANCELED' : currentStatus);
      setReason('');
    }
  }, [open, tenantId, currentStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return;
    await mutation.mutateAsync({
      tenantId,
      payload: { status, reason: reason.trim() },
    });
    setReason('');
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (mutation.isPending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update Subscription Status</DialogTitle>
          <DialogDescription>
            Override subscription state for{' '}
            <span className="font-medium text-foreground">{tenantName}</span>. Setting{' '}
            <span className="font-medium text-foreground">EXPIRED</span> puts the tenant into
            read-only mode immediately.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sub-status">New Status</Label>
            <Select
              value={status}
              onValueChange={(val) =>
                setStatus(val as 'ACTIVE' | 'PAST_DUE' | 'EXPIRED' | 'CANCELED')
              }
            >
              <SelectTrigger id="sub-status" className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PAST_DUE">Past Due</SelectItem>
                <SelectItem value="EXPIRED">Expired (Read-Only Mode)</SelectItem>
                <SelectItem value="CANCELED">Canceled</SelectItem>
                <SelectItem value="ACTIVE">Active (requires future period)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="status-reason">Audit Reason (required)</Label>
            <Textarea
              id="status-reason"
              placeholder="e.g. Customer requested cancellation via WhatsApp"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              required
              minLength={3}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={status === 'EXPIRED' || status === 'CANCELED' ? 'destructive' : 'default'}
              disabled={mutation.isPending || reason.trim().length < 3}
            >
              {mutation.isPending ? 'Updating...' : 'Apply Status'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
