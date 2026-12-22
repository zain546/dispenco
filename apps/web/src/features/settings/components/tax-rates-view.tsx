'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Percent, Plus, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { TableSkeleton } from '@/components/ui/table-skeleton';
import { useStore } from '@/context/store-context';
import type { TaxRateData } from '../services/tax-rates-api';
import {
  useCreateTaxRate,
  useDeleteTaxRate,
  useTaxRates,
  useUpdateTaxRate,
} from '../hooks/use-settings-queries';

const STANDARD_PHARMACY_PRESETS: TaxRateData[] = [
  { code: 'EXEMPT', name: 'Exempt Medicines (0%)', ratePercent: 0, isDefault: true },
  { code: 'GST18', name: 'Standard GST / VAT (Cosmetics & OTC)', ratePercent: 18, isDefault: false },
];

export function TaxRatesView() {
  const { stores, activeStore, isStoreReady } = useStore();
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');

  useEffect(() => {
    if (activeStore?.id) {
      setSelectedStoreId(activeStore.id);
    }
  }, [activeStore?.id]);

  const selectedStore = useMemo(() => {
    if (selectedStoreId) {
      const match = stores.find((s) => s.id === selectedStoreId);
      if (match) return match;
    }
    return activeStore ?? stores[0] ?? null;
  }, [selectedStoreId, stores, activeStore]);

  const {
    data: taxRates = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useTaxRates(selectedStore?.id, isStoreReady && Boolean(selectedStore?.id));
  const createMutation = useCreateTaxRate();
  const updateMutation = useUpdateTaxRate();
  const deleteMutation = useDeleteTaxRate();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaxRateData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaxRateData | null>(null);
  const [isAddingPresets, setIsAddingPresets] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [ratePercent, setRatePercent] = useState('0');
  const [isDefault, setIsDefault] = useState(false);

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const handleOpenCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setRatePercent('0');
    setIsDefault(taxRates.length === 0);
    setModalOpen(true);
  };

  const handleOpenEdit = (rate: TaxRateData) => {
    setEditing(rate);
    setCode(rate.code);
    setName(rate.name);
    setRatePercent(String(Number(rate.ratePercent ?? 0)));
    setIsDefault(Boolean(rate.isDefault));
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRate = Number(ratePercent);
    if (!code.trim() || !name.trim() || Number.isNaN(parsedRate) || parsedRate < 0 || parsedRate > 100) {
      return;
    }

    if (!selectedStore?.id) return;

    const payload: TaxRateData = {
      storeId: selectedStore.id,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      ratePercent: parsedRate,
      isDefault,
    };

    try {
      if (editing?.id) {
        await updateMutation.mutateAsync({ id: editing.id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      setModalOpen(false);
    } catch {
      /* Error feedback is displayed by mutation onError */
    }
  };

  const handleAddPresets = async () => {
    if (!selectedStore?.id) return;
    setIsAddingPresets(true);
    try {
      for (const preset of STANDARD_PHARMACY_PRESETS) {
        const alreadyExists = taxRates.some(
          (t) => t.code.toUpperCase() === preset.code,
        );
        if (!alreadyExists) {
          await createMutation.mutateAsync({
            ...preset,
            storeId: selectedStore.id,
          });
        }
      }
    } catch {
      /* Error feedback is displayed by createMutation onError */
    } finally {
      setIsAddingPresets(false);
    }
  };

  const handleSetDefault = async (rate: TaxRateData) => {
    if (!rate.id) return;
    try {
      await updateMutation.mutateAsync({ id: rate.id, payload: { isDefault: true } });
    } catch {
      /* Error feedback is displayed by mutation onError */
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
    } catch {
      /* Error feedback is displayed by deleteMutation onError */
    }
  };

  return (
    <div className="space-y-6">
      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Percent className="size-4 text-primary" />
              Tax Rates &amp; GST Profiles
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              {selectedStore
                ? `Manage tax codes and the default GST/VAT rate for ${selectedStore.name}. Switching branches automatically applies that branch's tax rates at POS.`
                : 'Define per-branch tax codes (e.g. 0% Exempt Medicines and Standard GST/VAT) applied across products and POS checkout.'}
            </CardDescription>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
            {stores.length > 1 && selectedStore && (
              <Select
                value={selectedStore.id}
                onValueChange={(val) => setSelectedStoreId(val)}
              >
                <SelectTrigger className="w-full sm:w-48 h-9 sm:h-8.5 text-xs">
                  <SelectValue placeholder="Select branch">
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
            <Button
              size="sm"
              className="h-9 sm:h-8.5 text-xs gap-1.5 shrink-0 w-full sm:w-auto"
              disabled={!isStoreReady || !selectedStore}
              onClick={handleOpenCreate}
            >
              <Plus className="size-3.5" />
              Add Tax Rate
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isError ? (
            <ErrorState onRetry={() => void refetch()} isRetrying={isFetching} />
          ) : isLoading ? (
            <div className="p-4">
              <TableSkeleton rows={4} columns={4} />
            </div>
          ) : taxRates.length === 0 ? (
            <EmptyState
              icon={Percent}
              title={`No Tax Profiles for ${selectedStore?.name || 'This Branch'}`}
              description="All sales in this branch currently default to 0% tax. Add tax profiles (for example, 0% Exempt Medicines and 18% GST/VAT) and mark one as Default for this branch."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1.5"
                    disabled={!isStoreReady || isAddingPresets}
                    onClick={handleAddPresets}
                  >
                    <Sparkles className="size-3.5 text-primary" />
                    {isAddingPresets ? 'Adding Presets...' : 'Quick-Add Pharmacy Presets (0% & 18%)'}
                  </Button>
                  <Button size="sm" className="h-8 text-xs gap-1.5" disabled={!isStoreReady} onClick={handleOpenCreate}>
                    <Plus className="size-3.5" />
                    Add Tax Rate
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              {/* Mobile Stacked Tax Cards */}
              <div className="divide-y divide-border/60 sm:hidden">
                {taxRates.map((rate) => {
                  const rateLabel = `${Number(rate.ratePercent).toFixed(2).replace(/\.00$/, '')}%`;
                  return (
                    <div key={rate.id || rate.code} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {rate.code}
                            </span>
                            {rate.isDefault && (
                              <Badge
                                variant="outline"
                                className="text-[10px] font-semibold gap-1.5 px-2 py-0.5 bg-primary/12 text-primary border-primary/30"
                              >
                                <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                                Default
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{rate.name}</p>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-foreground shrink-0">
                          {rateLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div>
                          {!rate.isDefault && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                              disabled={isSaving}
                              onClick={() => void handleSetDefault(rate)}
                            >
                              Set Default
                            </Button>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs gap-1"
                            onClick={() => handleOpenEdit(rate)}
                          >
                            <Pencil className="size-3" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                            aria-label={`Delete ${rate.name}`}
                            onClick={() => setDeleteTarget(rate)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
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
                      <TableHead className="pl-6">Tax Code</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Default</TableHead>
                      <TableHead className="text-right pr-6">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {taxRates.map((rate) => (
                      <TableRow key={rate.id || rate.code}>
                        <TableCell className="pl-6 font-mono text-xs font-semibold">
                          {rate.code}
                        </TableCell>
                        <TableCell className="text-xs font-medium">{rate.name}</TableCell>
                        <TableCell className="text-xs font-semibold tabular-nums">
                          {Number(rate.ratePercent).toFixed(2).replace(/\.00$/, '')}%
                        </TableCell>
                        <TableCell>
                          {rate.isDefault ? (
                            <Badge
                              variant="outline"
                              className="text-[11px] font-semibold gap-1.5 px-2.5 py-0.5 bg-primary/12 text-primary border-primary/30"
                            >
                              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                              Default
                            </Badge>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2.5 text-[11px] font-medium text-muted-foreground hover:text-primary hover:bg-primary/10"
                              disabled={isSaving}
                              onClick={() => void handleSetDefault(rate)}
                            >
                              Set Default
                            </Button>
                          )}
                        </TableCell>
                        <TableCell className="text-right pr-6">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => handleOpenEdit(rate)}
                            >
                              <Pencil className="size-3" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                              aria-label={`Delete ${rate.name}`}
                              onClick={() => setDeleteTarget(rate)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Tax Rate Modal */}
      <Dialog
        open={modalOpen}
        onOpenChange={(nextOpen) => {
          if (isSaving) return;
          setModalOpen(nextOpen);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing?.id ? 'Edit Tax Rate' : 'Add Tax Rate'}</DialogTitle>
            <DialogDescription>
              Tax codes can be assigned to individual products in Inventory and used automatically during POS billing.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tax-code" className="text-xs">
                  Code
                </Label>
                <Input
                  id="tax-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. GST18"
                  maxLength={20}
                  required
                  className="h-9 text-xs font-mono uppercase"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tax-percent" className="text-xs">
                  Rate (%)
                </Label>
                <Input
                  id="tax-percent"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={ratePercent}
                  onChange={(e) => setRatePercent(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tax-name" className="text-xs">
                Name / Label
              </Label>
              <Input
                id="tax-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Standard GST (Cosmetics & OTC)"
                maxLength={80}
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/30 p-3">
              <div className="space-y-0.5 pr-3">
                <Label htmlFor="tax-default" className="text-xs font-medium cursor-pointer">
                  Set as Default Tax Rate
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Applied automatically at POS to products without a specific tax code in{' '}
                  {selectedStore?.name || 'this branch'}.
                </p>
              </div>
              <Switch id="tax-default" checked={isDefault} onCheckedChange={setIsDefault} />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!isStoreReady || isSaving || !code.trim() || !name.trim()}>
                {isSaving ? 'Saving...' : editing?.id ? 'Save Changes' : 'Save Tax Rate'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete tax rate "${deleteTarget?.name ?? ''}"?`}
        description="Existing historical sales are unaffected. Products referencing this tax code will fall back to this branch's default tax rate (or 0% if none is set), except products retaining EXEMPT or ZERO codes still defined in another branch which continue to resolve at 0%."
        confirmLabel="Delete Tax Rate"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
