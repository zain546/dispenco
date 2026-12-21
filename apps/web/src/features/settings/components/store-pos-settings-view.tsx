'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Building2,
  Check,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Store,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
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
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CreateStoreModal } from '@/components/create-store-modal';
import { CurrencySelect } from '@/components/currency-select';
import { EditBranchModal } from './edit-branch-modal';
import { StatusBadge } from '@/components/ui/status-badge';
import { useStore } from '@/context/store-context';
import { useAuth } from '@/context/auth-context';
import {
  DEFAULT_STORE_CURRENCY,
  getAddressPlaceholderForCurrency,
  normalizeCurrencyCode,
} from '@/lib/currency';
import type { StoreData } from '@/lib/stores-api';
import {
  DEFAULT_POS_PREFERENCES,
  getPosPreferences,
  savePosPreferences,
  type PosPreferences,
} from '@/lib/pos-preferences';
import { printThermalReceipt } from '@/features/sales/utils/thermal-print';
import { buildSampleTestSale } from '../utils/test-receipt';
import {
  useAllStoresWithArchived,
  useDeleteStore,
  usePermanentDeleteStore,
  useRestoreStore,
  useUpdateStore,
} from '../hooks/use-settings-queries';

export function StorePosSettingsView() {
  const { stores, activeStore, isStoreReady, setActiveStoreId } = useStore();
  const { user } = useAuth();
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<StoreData | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<StoreData | null>(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<StoreData | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const selectedStore = useMemo<StoreData | null>(() => {
    if (selectedStoreId) {
      return stores.find((s) => s.id === selectedStoreId) ?? activeStore ?? stores[0] ?? null;
    }
    return activeStore ?? stores[0] ?? null;
  }, [selectedStoreId, stores, activeStore]);

  // Store form fields
  const [name, setName] = useState(() => selectedStore?.name ?? '');
  const [address, setAddress] = useState(() => selectedStore?.address ?? '');
  const [currency, setCurrency] = useState<string>(() =>
    normalizeCurrencyCode(selectedStore?.currency),
  );
  const [taxRate, setTaxRate] = useState(() => String(Number(selectedStore?.taxRate ?? 0)));
  const [expiryAlertDays, setExpiryAlertDays] = useState(() =>
    String(selectedStore?.expiryAlertDays ?? 180),
  );
  const [receiptFooter, setReceiptFooter] = useState(() => selectedStore?.receiptFooter ?? '');

  // Per-counter POS / Thermal printer preferences
  const [posPrefs, setPosPrefs] = useState<PosPreferences>(DEFAULT_POS_PREFERENCES);

  const updateStore = useUpdateStore();
  const deleteStore = useDeleteStore();
  const restoreStore = useRestoreStore();
  const permanentDeleteStore = usePermanentDeleteStore();
  const { data: allStoresData } = useAllStoresWithArchived();

  const allStores = allStoresData ?? stores;
  const activeBranches = useMemo(() => allStores.filter((s) => s.isActive), [allStores]);
  const archivedBranches = useMemo(() => allStores.filter((s) => !s.isActive), [allStores]);
  const displayedBranches = showArchived ? allStores : activeBranches;

  useEffect(() => {
    setPosPrefs(getPosPreferences());
  }, []);

  const syncFormFromStore = React.useCallback((store: StoreData) => {
    setName(store.name ?? '');
    setAddress(store.address ?? '');
    setCurrency(normalizeCurrencyCode(store.currency));
    setTaxRate(String(Number(store.taxRate ?? 0)));
    setExpiryAlertDays(String(store.expiryAlertDays ?? 180));
    setReceiptFooter(store.receiptFooter ?? '');
  }, []);

  useEffect(() => {
    if (!selectedStore) return;
    syncFormFromStore(selectedStore);
  }, [selectedStore, syncFormFromStore]);

  const isStoreDirty = useMemo(() => {
    if (!selectedStore) return false;
    return (
      name.trim() !== (selectedStore.name ?? '').trim() ||
      address.trim() !== (selectedStore.address ?? '').trim() ||
      normalizeCurrencyCode(currency) !== normalizeCurrencyCode(selectedStore.currency) ||
      taxRate.trim() === '' ||
      Number(taxRate) !== Number(selectedStore.taxRate ?? 0) ||
      expiryAlertDays.trim() === '' ||
      Number(expiryAlertDays) !== Number(selectedStore.expiryAlertDays ?? 180) ||
      receiptFooter.trim() !== (selectedStore.receiptFooter ?? '').trim()
    );
  }, [selectedStore, name, address, currency, taxRate, expiryAlertDays, receiptFooter]);

  const handleResetStoreForm = () => {
    if (!selectedStore) return;
    syncFormFromStore(selectedStore);
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore || !isStoreDirty || name.trim().length < 2) return;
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
        id: selectedStore.id,
        payload: {
          name: name.trim(),
          address: address.trim(),
          currency: currency.trim() || DEFAULT_STORE_CURRENCY,
          taxRate: parsedTax,
          expiryAlertDays: parsedExpiry,
          receiptFooter: receiptFooter.trim(),
        },
      });
    } catch {
      /* Error feedback is displayed by useUpdateStore onError */
    }
  };

  const handlePrefChange = (patch: Partial<PosPreferences>) => {
    const updated = savePosPreferences(patch);
    setPosPrefs(updated);
    toast.success('Counter printer preferences updated for this device');
  };

  const handlePrintTestReceipt = () => {
    const sampleSale = buildSampleTestSale({
      storeId: selectedStore?.id,
      storeName: name.trim() || selectedStore?.name || 'Dispenco Pharmacy',
      storeAddress: address.trim() || selectedStore?.address || undefined,
      currency: currency.trim() || selectedStore?.currency || DEFAULT_STORE_CURRENCY,
      receiptFooter: receiptFooter.trim() || undefined,
      cashierId: user?.id,
      cashierName: user?.name,
    });

    const ok = printThermalReceipt(sampleSale, {
      storeName: name.trim() || selectedStore?.name,
      paperWidth: posPrefs.paperWidth,
    });
    if (!ok) {
      toast.error('Unable to open print dialog in this browser');
    }
  };

  const handleArchiveStore = async () => {
    if (!archiveTarget) return;
    try {
      await deleteStore.mutateAsync(archiveTarget.id);
      if (selectedStoreId === archiveTarget.id) {
        setSelectedStoreId('');
      }
      setArchiveTarget(null);
    } catch {
      /* Error feedback is displayed by useDeleteStore onError */
    }
  };

  const handleRestoreStore = async (store: StoreData) => {
    try {
      await restoreStore.mutateAsync(store.id);
    } catch {
      /* Error feedback is displayed by useRestoreStore onError */
    }
  };

  const handlePermanentDeleteStore = async () => {
    if (!permanentDeleteTarget) return;
    try {
      await permanentDeleteStore.mutateAsync(permanentDeleteTarget.id);
      if (selectedStoreId === permanentDeleteTarget.id) {
        setSelectedStoreId('');
      }
      setPermanentDeleteTarget(null);
    } catch {
      /* Error feedback is displayed by usePermanentDeleteStore onError */
    }
  };

  const activeStoreCount = activeBranches.length;

  return (
    <div className="space-y-6">
      {/* Store Profile & Receipt Settings */}
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm sm:text-base flex items-center gap-2 whitespace-nowrap">
                <Store className="size-4 text-primary shrink-0" aria-hidden="true" />
                <span>Branch Profile &amp; Receipts</span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Configure your pharmacy name, address, FEFO expiry warning threshold, and custom thermal receipt footer.
              </CardDescription>
            </div>

            {stores.length > 1 && selectedStore && (
              <Select
                value={selectedStore.id}
                onValueChange={(val) => setSelectedStoreId(val)}
              >
                <SelectTrigger className="w-full sm:w-56 h-9 text-xs">
                  <SelectValue placeholder="Select branch to edit">
                    {selectedStore.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {stores.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </CardHeader>

        <form onSubmit={handleSaveStore}>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="store-name" className="text-xs">
                  Pharmacy / Branch Name
                </Label>
                <Input
                  id="store-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Al-Shifa Pharmacy — Gulberg Branch"
                  required
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="store-address" className="text-xs">
                  Street Address (printed on receipts)
                </Label>
                <Input
                  id="store-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={getAddressPlaceholderForCurrency(currency)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="store-currency" className="text-xs">
                  Currency
                </Label>
                <CurrencySelect
                  id="store-currency"
                  value={currency}
                  onValueChange={setCurrency}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="store-tax-rate" className="text-xs">
                  Default Store Tax Rate (%)
                </Label>
                <Input
                  id="store-tax-rate"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="h-9 text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Keep 0% for exempt medicines; set product-specific rates under Tax Rates.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="store-expiry-days" className="text-xs">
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
                    id="store-expiry-days"
                    type="number"
                    min={1}
                    max={365}
                    value={expiryAlertDays}
                    onChange={(e) => setExpiryAlertDays(e.target.value)}
                    className="h-9 text-xs w-24 tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">days before expiry</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <div className="lg:col-span-2 space-y-1.5">
                <Label htmlFor="store-receipt-footer" className="text-xs">
                  Custom Thermal Receipt Footer
                </Label>
                <Textarea
                  id="store-receipt-footer"
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  placeholder="e.g. Thank you! No returns without original receipt within 7 days. DRAP Reg #..."
                  rows={3}
                  className="text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Printed at the bottom of every 58mm/80mm thermal slip and A4 invoice for this branch.
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3.5 text-center space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                  <ReceiptText className="size-3" />
                  Receipt Preview ({posPrefs.paperWidth})
                </div>
                <div className="font-mono text-[11px] font-bold text-foreground truncate pt-1">
                  {name.trim() || 'Pharmacy Store'}
                </div>
                {address.trim() && (
                  <div className="font-mono text-[10px] text-muted-foreground line-clamp-2">
                    {address.trim()}
                  </div>
                )}
                <div className="border-t border-dashed border-border/80 my-2" />
                <div className="font-mono text-[10px] text-muted-foreground italic line-clamp-3">
                  {receiptFooter.trim() ||
                    'Thank you for choosing us! Retain receipt for returns/exchanges within 7 days.'}
                </div>
              </div>
            </div>
          </CardContent>

          <CardFooter className="border-t border-border/60 pt-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <span className="text-xs text-muted-foreground text-center sm:text-left">
              {isStoreDirty ? 'You have unsaved branch changes.' : 'All changes saved.'}
            </span>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {isStoreDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 sm:h-8.5 text-xs flex-1 sm:flex-none"
                  disabled={updateStore.isPending}
                  onClick={handleResetStoreForm}
                >
                  Discard
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                className="h-9 sm:h-8.5 text-xs gap-1.5 flex-1 sm:flex-none"
                disabled={
                  !selectedStore || !isStoreDirty || name.trim().length < 2 || updateStore.isPending
                }
              >
                <Check className="size-3.5" />
                {updateStore.isPending ? 'Saving...' : 'Save Branch Settings'}
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>

      {/* POS & Thermal Printer Preferences (Per Counter / Browser) */}
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm sm:text-base flex items-center gap-2 whitespace-nowrap">
                <Printer className="size-4 text-primary shrink-0" aria-hidden="true" />
                <span>Thermal Printer &amp; POS</span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Saved locally for this browser/counter so different counters can use 80mm or 58mm printers independently.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 sm:h-8 text-xs gap-1.5 shrink-0 w-full sm:w-auto"
              onClick={handlePrintTestReceipt}
            >
              <Printer className="size-3.5" />
              Print Test Receipt
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="thermal-paper-width" className="text-xs">
                Thermal Paper Roll Width
              </Label>
              <Select
                value={posPrefs.paperWidth}
                onValueChange={(val) =>
                  handlePrefChange({ paperWidth: val as PosPreferences['paperWidth'] })
                }
              >
                <SelectTrigger id="thermal-paper-width" className="w-full h-9 text-xs">
                  <SelectValue>
                    {posPrefs.paperWidth === '58mm'
                      ? '58mm Compact Thermal Roll'
                      : '80mm Standard POS Roll (Recommended)'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="80mm">80mm Standard POS Roll (Recommended)</SelectItem>
                  <SelectItem value="58mm">58mm Compact Thermal Roll</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="default-print-format" className="text-xs">
                Default Receipt Format
              </Label>
              <Select
                value={posPrefs.defaultPrintFormat}
                onValueChange={(val) =>
                  handlePrefChange({
                    defaultPrintFormat: val as PosPreferences['defaultPrintFormat'],
                  })
                }
              >
                <SelectTrigger id="default-print-format" className="w-full h-9 text-xs">
                  <SelectValue>
                    {posPrefs.defaultPrintFormat === 'a4'
                      ? 'A4 Tax Invoice PDF'
                      : 'Thermal Slip (58mm / 80mm)'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="thermal">Thermal Slip (58mm / 80mm)</SelectItem>
                  <SelectItem value="a4">A4 Tax Invoice PDF</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/25 p-3.5">
            <div className="space-y-0.5 pr-4">
              <Label htmlFor="auto-print-sale" className="text-xs font-medium leading-snug cursor-pointer">
                Auto-open print dialog after completing a POS sale
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Saves a click on busy counters by automatically opening the receipt print dialog on checkout.
              </p>
            </div>
            <Switch
              id="auto-print-sale"
              checked={posPrefs.autoPrintAfterSale}
              onCheckedChange={(checked) => handlePrefChange({ autoPrintAfterSale: checked })}
            />
          </div>
        </CardContent>
      </Card>

      {/* Branches Directory */}
      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base flex items-center gap-2 whitespace-nowrap">
              <Building2 className="size-4 text-primary shrink-0" aria-hidden="true" />
              <span>Pharmacy Branches ({activeBranches.length})</span>
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Add additional branches to unlock inter-store transfers and Chain Operations.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {archivedBranches.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant={showArchived ? 'secondary' : 'outline'}
                className="h-9 sm:h-8 text-xs gap-1.5 shrink-0 flex-1 sm:flex-none"
                onClick={() => setShowArchived((prev) => !prev)}
              >
                <Archive className="size-3.5" />
                <span>
                  {showArchived
                    ? `Hide Archived (${archivedBranches.length})`
                    : `Archived (${archivedBranches.length})`}
                </span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="h-9 sm:h-8 text-xs gap-1.5 shrink-0 flex-1 sm:flex-none"
              onClick={() => setCreateModalOpen(true)}
            >
              <Plus className="size-3.5" />
              Add Branch
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {/* Mobile Stacked Branch Cards */}
          <div className="divide-y divide-border/60 sm:hidden">
            {displayedBranches.map((s) => {
              const isCurrent = s.isActive && activeStore?.id === s.id;
              const canArchive = s.isActive && activeStoreCount > 1;
              const canHardDelete =
                Boolean(s.canPermanentlyDelete) && (!s.isActive || activeStoreCount > 1);
              return (
                <div
                  key={s.id}
                  className={
                    isCurrent
                      ? 'p-4 space-y-3 bg-primary/[0.06] border-l-2 border-l-primary opacity-100 transition-all'
                      : s.isActive
                        ? 'p-4 space-y-3 opacity-80 hover:opacity-100 transition-opacity'
                        : 'p-4 space-y-3 bg-muted/15 opacity-70 hover:opacity-100 transition-opacity'
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-foreground flex items-center gap-2 flex-wrap">
                        <span className="truncate">{s.name}</span>
                        {isCurrent && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-semibold gap-1.5 px-2 py-0.5 bg-primary/15 text-primary border-primary/35"
                          >
                            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                            Active Branch
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {s.address || 'No address configured'}
                      </div>
                    </div>
                    <StatusBadge
                      variant={s.isActive ? 'success' : 'neutral'}
                      label={s.isActive ? 'Active' : 'Archived'}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {normalizeCurrencyCode(s.currency)} • {Number(s.taxRate ?? 0)}% tax •{' '}
                      {s.expiryAlertDays ?? 180}d alert
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {s.isActive ? (
                        <>
                          {!isCurrent && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={!isStoreReady || !stores.some((st) => st.id === s.id)}
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                if (!isStoreReady || !stores.some((st) => st.id === s.id)) return;
                                setActiveStoreId(s.id);
                                setSelectedStoreId(s.id);
                                toast.success(`Switched active branch to ${s.name}`);
                              }}
                            >
                              Switch
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => setEditTarget(s)}
                          >
                            Edit
                          </Button>
                          {canArchive && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10"
                              title="Archive branch (can be restored later)"
                              aria-label={`Archive ${s.name}`}
                              onClick={() => setArchiveTarget(s)}
                            >
                              <Archive className="size-3.5" />
                            </Button>
                          )}
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs gap-1"
                          disabled={restoreStore.isPending}
                          onClick={() => void handleRestoreStore(s)}
                        >
                          <RotateCcw className="size-3" />
                          Restore
                        </Button>
                      )}
                      {canHardDelete && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                          title="Permanently delete empty branch (0 sales & 0 batches)"
                          aria-label={`Permanently delete ${s.name}`}
                          onClick={() => setPermanentDeleteTarget(s)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Branch</TableHead>
                  <TableHead>Currency &amp; Policy</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right pr-6">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedBranches.map((s) => {
                  const isCurrent = s.isActive && activeStore?.id === s.id;
                  const canArchive = s.isActive && activeStoreCount > 1;
                  const canHardDelete =
                    Boolean(s.canPermanentlyDelete) && (!s.isActive || activeStoreCount > 1);
                  return (
                    <TableRow
                      key={s.id}
                      className={
                        isCurrent
                          ? 'bg-primary/[0.06] hover:bg-primary/[0.09] opacity-100 transition-all'
                          : s.isActive
                            ? 'opacity-80 hover:opacity-100 transition-opacity'
                            : 'bg-muted/15 opacity-70 hover:opacity-100 transition-opacity'
                      }
                    >
                      <TableCell
                        className={
                          isCurrent
                            ? 'pl-6 border-l-2 border-l-primary'
                            : 'pl-6'
                        }
                      >
                        <div className="font-semibold text-xs text-foreground flex items-center gap-2">
                          <span>{s.name}</span>
                          {isCurrent && (
                            <Badge
                              variant="outline"
                              className="text-[10px] font-semibold gap-1.5 px-2 py-0.5 bg-primary/15 text-primary border-primary/35"
                            >
                              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                              Active Branch
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {s.address || 'No address configured'}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {normalizeCurrencyCode(s.currency)} • {Number(s.taxRate ?? 0)}% tax •{' '}
                        {s.expiryAlertDays ?? 180}d expiry alert
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          variant={s.isActive ? 'success' : 'neutral'}
                          label={s.isActive ? 'Active' : 'Archived'}
                        />
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <div className="flex items-center justify-end gap-1.5">
                          {s.isActive ? (
                            <>
                              {!isCurrent && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={!isStoreReady || !stores.some((st) => st.id === s.id)}
                                  className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                                  onClick={() => {
                                    if (!isStoreReady || !stores.some((st) => st.id === s.id)) return;
                                    setActiveStoreId(s.id);
                                    setSelectedStoreId(s.id);
                                    toast.success(`Switched active branch to ${s.name}`);
                                  }}
                                >
                                  Switch
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => setEditTarget(s)}
                              >
                                Edit
                              </Button>
                              {canArchive && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-xs text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10"
                                  title="Archive branch (can be restored later)"
                                  aria-label={`Archive ${s.name}`}
                                  onClick={() => setArchiveTarget(s)}
                                >
                                  <Archive className="size-3.5" />
                                </Button>
                              )}
                            </>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs gap-1"
                              disabled={restoreStore.isPending}
                              onClick={() => void handleRestoreStore(s)}
                            >
                              <RotateCcw className="size-3" />
                              Restore
                            </Button>
                          )}
                          {canHardDelete && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                              title="Permanently delete empty branch (0 sales & 0 batches)"
                              aria-label={`Permanently delete ${s.name}`}
                              onClick={() => setPermanentDeleteTarget(s)}
                            >
                              <Trash2 className="size-3.5" />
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
        </CardContent>
      </Card>

      <CreateStoreModal open={createModalOpen} onOpenChange={setCreateModalOpen} />

      <EditBranchModal
        store={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(open) => !open && setEditTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={`Archive ${archiveTarget?.name ?? 'branch'}?`}
        description="Archived branches are hidden from POS operations while keeping all historical sales and batch records intact. You can restore this branch anytime from the Archived list."
        confirmLabel="Archive Branch"
        variant="default"
        isLoading={deleteStore.isPending}
        onConfirm={handleArchiveStore}
      />

      <ConfirmDialog
        open={Boolean(permanentDeleteTarget)}
        onOpenChange={(open) => !open && setPermanentDeleteTarget(null)}
        title={`Permanently delete ${permanentDeleteTarget?.name ?? 'branch'}?`}
        description="This branch has no sales, stock batches, purchase orders, transfers, or prescriptions. Deleting it will permanently remove the branch and cannot be undone."
        confirmLabel="Delete Permanently"
        variant="destructive"
        isLoading={permanentDeleteStore.isPending}
        onConfirm={handlePermanentDeleteStore}
      />
    </div>
  );
}
