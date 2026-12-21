'use client';

import React, { useEffect, useState } from 'react';
import { Info, Percent, Plus, Pencil, Sparkles, Star, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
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
import type { TaxRateData } from '../services/tax-rates-api';
import {
  useCreateTaxRate,
  useDeleteTaxRate,
  useTaxRates,
  useUpdateTaxRate,
} from '../hooks/use-settings-queries';

const PAKISTAN_PRESETS: TaxRateData[] = [
  { code: 'EXEMPT', name: 'Exempt Medicines (DRAP)', ratePercent: 0, isDefault: true },
  { code: 'GST18', name: 'Standard GST (Cosmetics / OTC)', ratePercent: 18, isDefault: false },
];

export function TaxRatesView() {
  const { data: taxRates = [], isLoading, isError, refetch, isFetching } = useTaxRates();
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
  const hasPersistedRates = taxRates.some((r) => Boolean(r.id));
  const isShowingBuiltInFallbacks = taxRates.length > 0 && !hasPersistedRates;

  useEffect(() => {
    if (!modalOpen) return;
    if (editing) {
      setCode(editing.code);
      setName(editing.name);
      setRatePercent(String(Number(editing.ratePercent ?? 0)));
      setIsDefault(Boolean(editing.isDefault));
    } else {
      setCode('');
      setName('');
      setRatePercent('0');
      setIsDefault(!hasPersistedRates);
    }
  }, [modalOpen, editing, hasPersistedRates]);

  const handleOpenCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (rate: TaxRateData) => {
    setEditing(rate);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRate = Number(ratePercent);
    if (!code.trim() || !name.trim() || Number.isNaN(parsedRate) || parsedRate < 0 || parsedRate > 100) {
      return;
    }

    const payload: TaxRateData = {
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
    setIsAddingPresets(true);
    try {
      for (const preset of PAKISTAN_PRESETS) {
        const alreadyPersisted = taxRates.some(
          (t) => Boolean(t.id) && t.code.toUpperCase() === preset.code,
        );
        if (!alreadyPersisted) {
          await createMutation.mutateAsync(preset);
        }
      }
    } catch {
      /* Error feedback is displayed by createMutation onError */
    } finally {
      setIsAddingPresets(false);
    }
  };

  const handleSetDefault = async (rate: TaxRateData) => {
    try {
      if (rate.id) {
        await updateMutation.mutateAsync({ id: rate.id, payload: { isDefault: true } });
      } else {
        await createMutation.mutateAsync({
          code: rate.code,
          name: rate.name,
          ratePercent: Number(rate.ratePercent ?? 0),
          isDefault: true,
        });
      }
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
      {isShowingBuiltInFallbacks && (
        <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <Info className="size-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-foreground">Using Built-In Default Tax Profiles</p>
              <p className="text-muted-foreground mt-0.5">
                Save standard pharmacy presets (0% Exempt + 18% GST) or add a custom rate to manage your own tax codes.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-9 sm:h-8 text-xs gap-1.5 shrink-0 w-full sm:w-auto"
            disabled={isAddingPresets}
            onClick={handleAddPresets}
          >
            <Sparkles className="size-3.5 text-primary" />
            {isAddingPresets ? 'Saving Presets...' : 'Save Standard Presets'}
          </Button>
        </div>
      )}

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Percent className="size-4 text-primary" />
              Tax Rates &amp; GST Profiles
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Define reusable tax codes (e.g. 0% Exempt Medicines and Standard GST/VAT for OTC items) applied across products and POS checkout.
            </CardDescription>
          </div>
          <Button
            size="sm"
            className="h-9 sm:h-8.5 text-xs gap-1.5 shrink-0 w-full sm:w-auto"
            onClick={handleOpenCreate}
          >
            <Plus className="size-3.5" />
            Add Tax Rate
          </Button>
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
              title="No Tax Rates Configured Yet"
              description="Add tax profiles for exempt medicines (0%) and taxable OTC/cosmetic products (e.g. 18% GST)."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1.5"
                    disabled={isAddingPresets}
                    onClick={handleAddPresets}
                  >
                    <Sparkles className="size-3.5 text-primary" />
                    {isAddingPresets ? 'Adding...' : 'Add Pakistan Pharmacy Presets (0% & 18%)'}
                  </Button>
                  <Button size="sm" className="h-8 text-xs gap-1.5" onClick={handleOpenCreate}>
                    <Plus className="size-3.5" />
                    Create Custom Rate
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              {/* Mobile Stacked Tax Cards */}
              <div className="divide-y divide-border/60 sm:hidden">
                {taxRates.map((rate) => {
                  const isPersisted = Boolean(rate.id);
                  const rateLabel = `${Number(rate.ratePercent).toFixed(2).replace(/\.00$/, '')}%`;
                  return (
                    <div key={rate.id || rate.code} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {rate.code}
                            </span>
                            {!isPersisted && (
                              <Badge variant="outline" className="text-[10px] font-sans font-normal">
                                Built-in
                              </Badge>
                            )}
                            {rate.isDefault && (
                              <Badge variant="secondary" className="text-[10px] gap-1">
                                <Star className="size-2.5 fill-current" />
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
                            {isPersisted ? 'Edit' : 'Customize'}
                          </Button>
                          {isPersisted && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                              aria-label={`Delete ${rate.name}`}
                              onClick={() => setDeleteTarget(rate)}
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
                      <TableHead className="pl-6">Tax Code</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Default</TableHead>
                      <TableHead className="text-right pr-6">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {taxRates.map((rate) => {
                      const isPersisted = Boolean(rate.id);
                      return (
                        <TableRow key={rate.id || rate.code}>
                          <TableCell className="pl-6 font-mono text-xs font-semibold">
                            <div className="flex items-center gap-1.5">
                              <span>{rate.code}</span>
                              {!isPersisted && (
                                <Badge variant="outline" className="text-[10px] font-sans font-normal">
                                  Built-in
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-medium">{rate.name}</TableCell>
                          <TableCell className="text-xs font-semibold tabular-nums">
                            {Number(rate.ratePercent).toFixed(2).replace(/\.00$/, '')}%
                          </TableCell>
                          <TableCell>
                            {rate.isDefault ? (
                              <Badge variant="secondary" className="text-[10px] gap-1">
                                <Star className="size-2.5 fill-current" />
                                Default
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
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
                                {isPersisted ? 'Edit' : 'Customize'}
                              </Button>
                              {isPersisted && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                                  aria-label={`Delete ${rate.name}`}
                                  onClick={() => setDeleteTarget(rate)}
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
            <DialogTitle>
              {editing?.id ? 'Edit Tax Rate' : editing ? 'Customize Built-In Tax Rate' : 'Add Tax Rate'}
            </DialogTitle>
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
                  Pre-selected automatically when adding new products.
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
              <Button type="submit" disabled={isSaving || !code.trim() || !name.trim()}>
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
        description="Existing historical sales are unaffected. Products referencing this tax code will fall back to the store's default rate."
        confirmLabel="Delete Tax Rate"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
