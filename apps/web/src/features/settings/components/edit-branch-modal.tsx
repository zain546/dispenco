'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Store } from 'lucide-react';
import { toast } from 'sonner';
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
import { CurrencySelect } from '@/components/currency-select';
import {
  DEFAULT_STORE_CURRENCY,
  getAddressPlaceholderForCurrency,
  normalizeCurrencyCode,
} from '@/lib/currency';
import type { StoreData } from '@/lib/stores-api';
import { useUpdateStore } from '../hooks/use-settings-queries';

interface EditBranchModalProps {
  store: StoreData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditBranchModal({ store, open, onOpenChange }: EditBranchModalProps) {
  const updateStore = useUpdateStore();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [currency, setCurrency] = useState<string>(DEFAULT_STORE_CURRENCY);
  const [taxRate, setTaxRate] = useState('0');
  const [expiryAlertDays, setExpiryAlertDays] = useState('180');
  const [receiptFooter, setReceiptFooter] = useState('');

  useEffect(() => {
    if (!open || !store) return;
    setName(store.name ?? '');
    setAddress(store.address ?? '');
    setCurrency(normalizeCurrencyCode(store.currency));
    setTaxRate(String(Number(store.taxRate ?? 0)));
    setExpiryAlertDays(String(store.expiryAlertDays ?? 180));
    setReceiptFooter(store.receiptFooter ?? '');
  }, [open, store]);

  const isDirty = useMemo(() => {
    if (!store) return false;
    return (
      name.trim() !== (store.name ?? '').trim() ||
      address.trim() !== (store.address ?? '').trim() ||
      normalizeCurrencyCode(currency) !== normalizeCurrencyCode(store.currency) ||
      taxRate.trim() === '' ||
      Number(taxRate) !== Number(store.taxRate ?? 0) ||
      expiryAlertDays.trim() === '' ||
      Number(expiryAlertDays) !== Number(store.expiryAlertDays ?? 180) ||
      receiptFooter.trim() !== (store.receiptFooter ?? '').trim()
    );
  }, [store, name, address, currency, taxRate, expiryAlertDays, receiptFooter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !isDirty || name.trim().length < 2) return;

    const parsedTax = Number(taxRate);
    const parsedExpiry = Number(expiryAlertDays);
    if (Number.isNaN(parsedTax) || parsedTax < 0 || parsedTax > 100) {
      toast.error('Tax rate must be between 0 and 100');
      return;
    }
    if (!Number.isInteger(parsedExpiry) || parsedExpiry < 1 || parsedExpiry > 365) {
      toast.error('Expiry alert days must be between 1 and 365');
      return;
    }

    try {
      await updateStore.mutateAsync({
        id: store.id,
        payload: {
          name: name.trim(),
          address: address.trim(),
          currency: normalizeCurrencyCode(currency),
          taxRate: parsedTax,
          expiryAlertDays: parsedExpiry,
          receiptFooter: receiptFooter.trim(),
        },
      });
      onOpenChange(false);
    } catch {
      /* Error feedback is displayed by useUpdateStore onError */
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (updateStore.isPending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Store className="size-4 text-primary shrink-0" aria-hidden="true" />
            <span className="truncate">Edit Branch — {store?.name}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Update branch details, currency, default tax rate, expiry alert window, and receipt footer.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="edit-branch-name" className="text-xs">
                Pharmacy / Branch Name *
              </Label>
              <Input
                id="edit-branch-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Al-Shifa Pharmacy"
                minLength={2}
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-branch-address" className="text-xs">
                Street Address
              </Label>
              <Input
                id="edit-branch-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={getAddressPlaceholderForCurrency(currency)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="edit-branch-currency" className="text-xs">
                Currency
              </Label>
              <CurrencySelect
                id="edit-branch-currency"
                value={currency}
                onValueChange={setCurrency}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-branch-tax" className="text-xs">
                Default Store Tax Rate (%)
              </Label>
              <Input
                id="edit-branch-tax"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="h-9 text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-branch-expiry" className="text-xs">
              FEFO Expiry Alert Window (Days)
            </Label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-border/80 bg-muted/35 p-0.5">
                {[30, 60, 90, 180].map((preset) => {
                  const isSelected = expiryAlertDays === String(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setExpiryAlertDays(String(preset))}
                      className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {preset}d
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  id="edit-branch-expiry"
                  type="number"
                  min={1}
                  max={365}
                  value={expiryAlertDays}
                  onChange={(e) => setExpiryAlertDays(e.target.value)}
                  className="h-9 text-xs w-24 tabular-nums"
                />
                <span className="text-xs text-muted-foreground">days</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-branch-footer" className="text-xs">
              Custom Thermal Receipt Footer
            </Label>
            <Textarea
              id="edit-branch-footer"
              rows={3}
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              placeholder="e.g. Thank you! No returns without original receipt within 7 days."
              className="text-xs resize-none"
            />
          </div>

          <DialogFooter className="pt-2 gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 sm:h-8.5 text-xs"
              disabled={updateStore.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-9 sm:h-8.5 text-xs gap-1.5"
              disabled={!store || !isDirty || name.trim().length < 2 || updateStore.isPending}
            >
              {updateStore.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
              {updateStore.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
