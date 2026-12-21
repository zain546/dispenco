'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Printer, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SaleItemData, SaleResponse, salesApi } from '@/features/sales/services/sales-api';
import type { TaxRateData } from '@/features/settings/services/tax-rates-api';
import { formatCurrency } from '@/lib/format';
import { useAuth } from '@/context/auth-context';
import { useStore } from '@/context/store-context';
import { useTaxRates } from '@/features/settings/hooks/use-settings-queries';
import { getErrorMessage } from '@/lib/errors';
import { getPosPreferences } from '@/lib/pos-preferences';
import {
  downloadA4TaxInvoicePdf,
  downloadThermalReceiptPdf,
  shareThermalReceiptOnWhatsApp,
  printThermalReceipt,
} from '../utils/pos-receipt-pdf';
import { toast } from 'sonner';

export interface ReceiptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sale: SaleResponse | null;
  storeName?: string;
  onNextSale: () => void;
}

function WhatsAppIcon({ className = 'size-3.5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.414-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 00-3.48-8.413z" />
    </svg>
  );
}

function formatTaxPercent(rate: number): string {
  return `${Number(rate.toFixed(2))}%`;
}

function formatSingleTaxLabel(
  item: Pick<SaleItemData, 'taxCode' | 'taxRate'>,
  tenantTaxRates: TaxRateData[],
  storeTaxRate: number,
): string | null {
  const rawCode = item.taxCode?.trim().toUpperCase();
  const matchedProfile = rawCode
    ? tenantTaxRates.find((tr) => tr.code.toUpperCase() === rawCode)
    : undefined;
  const itemRate =
    typeof item.taxRate === 'number' && item.taxRate > 0
      ? item.taxRate
      : matchedProfile
        ? Number(matchedProfile.ratePercent)
        : undefined;

  const rateStr = itemRate !== undefined ? formatTaxPercent(itemRate) : null;
  const rateDigits = itemRate !== undefined ? String(Number(itemRate.toFixed(2))) : null;

  const cleanCode = (code: string) => {
    if (!rateDigits) return code;
    const stripped = code.replace(new RegExp(`[_-]?${rateDigits}$`), '').replace(/[_-]+$/, '');
    return stripped || code;
  };

  if (matchedProfile) {
    const shortName = matchedProfile.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const label = shortName && shortName.length <= 22 ? shortName : cleanCode(matchedProfile.code);
    return rateStr ? `${label}, ${rateStr}` : label;
  }

  if (rawCode) {
    const label = cleanCode(rawCode);
    return rateStr ? `${label}, ${rateStr}` : label;
  }

  if (itemRate !== undefined && rateStr) {
    const defaultProfile = tenantTaxRates.find(
      (tr) => Number(tr.ratePercent) === itemRate && tr.isDefault,
    );
    if (defaultProfile) {
      const shortName = defaultProfile.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
      const label = shortName && shortName.length <= 22 ? shortName : cleanCode(defaultProfile.code);
      return `${label}, ${rateStr}`;
    }
    if (storeTaxRate > 0 && Math.abs(storeTaxRate - itemRate) < 0.01) {
      return `Store Default, ${rateStr}`;
    }
    return rateStr;
  }

  return null;
}

function getSaleTaxLabel(
  sale: SaleResponse,
  tenantTaxRates: TaxRateData[],
  storeTaxRate: number,
): string {
  const taxedItems = (sale.items || []).filter((it) => Number(it.taxApplied ?? 0) > 0);
  const descriptorSet = new Set<string>();

  for (const item of taxedItems) {
    const label = formatSingleTaxLabel(item, tenantTaxRates, storeTaxRate);
    if (label) descriptorSet.add(label);
  }

  const descriptors = Array.from(descriptorSet);
  if (descriptors.length === 1) return descriptors[0];
  if (descriptors.length === 2) return descriptors.join(' · ');
  if (descriptors.length > 2) return 'Mixed Rates';

  const base = Math.max(0, Number(sale.totalAmount ?? 0) - Number(sale.taxAmount ?? 0));
  if (base > 0) {
    const derivedRate = (Number(sale.taxAmount) / base) * 100;
    if (storeTaxRate > 0 && Math.abs(storeTaxRate - derivedRate) < 0.1) {
      return `Store Default, ${formatTaxPercent(storeTaxRate)}`;
    }
    return `GST/VAT, ${formatTaxPercent(derivedRate)}`;
  }

  return 'GST/VAT';
}

export function ReceiptModal({
  open,
  onOpenChange,
  sale,
  storeName,
  onNextSale,
}: ReceiptModalProps) {
  const { user: currentUser } = useAuth();
  const { activeStore } = useStore();
  const { data: tenantTaxRates = [] } = useTaxRates();
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const lastAutoPrintedSaleIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !sale?.id) return;
    if (lastAutoPrintedSaleIdRef.current === sale.id) return;
    const prefs = getPosPreferences();
    if (!prefs.autoPrintAfterSale) return;

    lastAutoPrintedSaleIdRef.current = sale.id;
    const saleForPrint: SaleResponse = {
      ...sale,
      cashierName:
        (sale.cashierName && sale.cashierName !== 'Pharmacy Staff' && sale.cashierName !== 'Staff'
          ? sale.cashierName
          : null) ||
        sale.user?.name ||
        currentUser?.name ||
        'Staff',
      user:
        sale.user ||
        (currentUser
          ? { id: currentUser.id, name: currentUser.name, email: currentUser.email }
          : undefined),
    };

    const isOfflineLocalSale = sale.id.startsWith('local-');
    const capturedCurrency = activeStore?.currency;

    if (prefs.defaultPrintFormat === 'a4') {
      if (isOfflineLocalSale) {
        void downloadA4TaxInvoicePdf(saleForPrint, {
          storeName: storeName || activeStore?.name,
          address: activeStore?.address || undefined,
          receiptFooter: activeStore?.receiptFooter || undefined,
          currency: capturedCurrency,
        });
      } else {
        window.open(`/pos/receipt/${sale.id}?print=1&format=a4`, '_blank', 'noopener,noreferrer');
      }
    } else {
      const printed = printThermalReceipt(saleForPrint, {
        storeName,
        paperWidth: prefs.paperWidth,
      });
      if (!printed && !isOfflineLocalSale) {
        window.open(`/pos/receipt/${sale.id}?print=1`, '_blank', 'noopener,noreferrer');
      }
    }
  }, [open, sale, storeName, currentUser, activeStore]);

  if (!sale) return null;

  const effectiveSale: SaleResponse = {
    ...sale,
    cashierName:
      (sale.cashierName && sale.cashierName !== 'Pharmacy Staff' && sale.cashierName !== 'Staff'
        ? sale.cashierName
        : null) ||
      sale.user?.name ||
      currentUser?.name ||
      'Staff',
    user: sale.user || (currentUser ? { id: currentUser.id, name: currentUser.name, email: currentUser.email } : undefined),
  };

  const posPrefs = getPosPreferences();
  const isOfflineLocalSale = sale.id.startsWith('local-');

  const handleDownload = async () => {
    const capturedCurrency = activeStore?.currency;
    const capturedStoreName = storeName || activeStore?.name;
    const capturedAddress = activeStore?.address || undefined;
    const capturedFooter = activeStore?.receiptFooter || undefined;
    setIsDownloadingPdf(true);
    try {
      if (posPrefs.defaultPrintFormat === 'a4') {
        await downloadA4TaxInvoicePdf(effectiveSale, {
          storeName: capturedStoreName,
          address: capturedAddress,
          receiptFooter: capturedFooter,
          currency: capturedCurrency,
        });
      } else {
        await downloadThermalReceiptPdf(effectiveSale, capturedStoreName, capturedCurrency);
      }
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSendWhatsApp = async () => {
    await shareThermalReceiptOnWhatsApp(effectiveSale, storeName);
    if (isOfflineLocalSale) return;
    const rawPhone = sale.customer?.phone || '';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    if (cleanPhone) {
      salesApi.sendDigitalInvoice(sale.id, cleanPhone).catch(() => {});
    }
  };

  const handlePrintDefault = () => {
    const prefs = getPosPreferences();
    if (prefs.defaultPrintFormat === 'a4') {
      if (isOfflineLocalSale) {
        void downloadA4TaxInvoicePdf(effectiveSale, {
          storeName: storeName || activeStore?.name,
          address: activeStore?.address || undefined,
          receiptFooter: activeStore?.receiptFooter || undefined,
          currency: activeStore?.currency,
        });
        return;
      }
      window.open(`/pos/receipt/${sale.id}?print=1&format=a4`, '_blank', 'noopener,noreferrer');
      return;
    }
    const printed = printThermalReceipt(effectiveSale, {
      storeName,
      paperWidth: prefs.paperWidth,
    });
    if (!printed && !isOfflineLocalSale) {
      window.open(`/pos/receipt/${sale.id}?print=1`, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md w-full">
        <DialogHeader className="text-center space-y-2">
          <div className="size-12 rounded-full bg-success/10 text-success flex items-center justify-center mx-auto border border-success/20">
            <CheckCircle2 className="size-7" />
          </div>
          <DialogTitle className="text-lg font-bold text-foreground">
            Sale Completed Successfully!
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Receipt <strong className="text-foreground">{sale.receiptNumber}</strong> recorded in pharmacy ledger.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 text-xs">
          <div className="p-3.5 rounded-xl bg-muted/40 border border-border/80 space-y-2">
            <div className="flex justify-between text-muted-foreground">
              <span>Receipt #:</span>
              <span className="font-mono font-bold text-foreground">{effectiveSale.receiptNumber}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Cashier:</span>
              <span className="font-semibold text-foreground">
                {effectiveSale.user?.name || effectiveSale.cashierName || currentUser?.name || 'Staff'}
              </span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Customer:</span>
              <span className="font-semibold text-foreground">{sale.customerName || 'Walk-in Customer'}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Doctor / Ref:</span>
              <span className="font-semibold text-foreground">{sale.doctorName || 'Self'}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Payment Method:</span>
              <Badge variant="outline" className="text-micro font-semibold uppercase">
                {sale.paymentMethod}
              </Badge>
            </div>
            {(Number(sale.taxAmount ?? 0) > 0 || Number(sale.discountAmount ?? 0) > 0) && (
              <div className="pt-1.5 border-t border-border/60 space-y-1.5">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal:</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatCurrency(
                      Number(
                        sale.subtotal ??
                          Math.max(
                            0,
                            Number(sale.totalAmount ?? 0) -
                              Number(sale.taxAmount ?? 0) +
                              Number(sale.discountAmount ?? 0),
                          ),
                      ),
                    )}
                  </span>
                </div>
                {Number(sale.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Discount:</span>
                    <span className="font-medium text-success tabular-nums">
                      -{formatCurrency(Number(sale.discountAmount))}
                    </span>
                  </div>
                )}
                {Number(sale.taxAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>
                      Tax ({getSaleTaxLabel(sale, tenantTaxRates, Number(activeStore?.taxRate ?? 0))}):
                    </span>
                    <span className="font-medium text-foreground tabular-nums">
                      +{formatCurrency(Number(sale.taxAmount))}
                    </span>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-between text-muted-foreground pt-1.5 border-t border-border/60">
              <span className="font-medium">Total Amount Paid:</span>
              <span className="font-extrabold text-sm text-primary tabular-nums">
                {formatCurrency(sale.totalAmount)}
              </span>
            </div>
          </div>

          {/* Items Summary */}
          <div className="space-y-1.5">
            <p className="font-semibold text-muted-foreground text-overline tracking-wider">
              Purchased Items ({sale.items?.length || 0})
            </p>
            <div className="max-h-40 overflow-y-auto divide-y divide-border/60 border border-border/60 rounded-xl p-2 bg-card custom-scrollbar">
              {(sale.items || []).map((item) => {
                const itemTaxLabel =
                  Number(item.taxApplied ?? 0) > 0
                    ? formatSingleTaxLabel(item, tenantTaxRates, Number(activeStore?.taxRate ?? 0))
                    : null;
                return (
                  <div key={item.id} className="py-1.5 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-foreground leading-tight truncate">{item.productName}</p>
                      <p className="text-micro text-muted-foreground">
                        {item.quantity} {item.unit} x {formatCurrency(item.unitPrice)}
                        {item.batchNumber ? ` (Batch ${item.batchNumber})` : ''}
                        {Number(item.taxApplied ?? 0) > 0
                          ? ` • Tax${itemTaxLabel ? ` (${itemTaxLabel})` : ''} ${formatCurrency(Number(item.taxApplied))}`
                          : ''}
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-foreground shrink-0">{formatCurrency(item.lineTotal)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 w-full">
          <div className="grid grid-cols-3 gap-2 w-full">
            <Button
              type="button"
              variant="outline"
              onClick={handleDownload}
              disabled={isDownloadingPdf}
              className="w-full h-9.5 px-2 text-xs font-semibold gap-1.5 cursor-pointer whitespace-nowrap overflow-hidden active:scale-98"
              title="Download Thermal Receipt PDF"
            >
              {isDownloadingPdf ? (
                <Loader2 className="size-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="size-3.5 text-primary shrink-0" />
              )}
              <span className="whitespace-nowrap">PDF</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleSendWhatsApp}
              className="w-full h-9.5 px-2 text-xs font-semibold gap-1.5 text-[#25D366] hover:text-[#25D366] border-[#25D366]/30 bg-[#25D366]/5 hover:bg-[#25D366]/15 dark:hover:bg-[#25D366]/20 cursor-pointer whitespace-nowrap overflow-hidden active:scale-98"
              title="Share receipt via WhatsApp"
            >
              <WhatsAppIcon className="size-3.5 shrink-0 text-[#25D366]" />
              <span className="whitespace-nowrap">WhatsApp</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                window.open(`/pos/receipt/${sale.id}`, '_blank');
              }}
              className="w-full h-9.5 px-2 text-xs gap-1.5 cursor-pointer font-medium whitespace-nowrap overflow-hidden active:scale-98"
              title="View full invoice & A4 options"
            >
              <Printer className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="whitespace-nowrap">Invoice</span>
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 w-full">
            <Button
              type="button"
              variant="outline"
              onClick={handlePrintDefault}
              className="w-full h-10.5 text-xs sm:text-sm font-bold gap-1.5 cursor-pointer border-primary/40 text-primary hover:bg-primary/5 active:scale-98"
              title={
                posPrefs.defaultPrintFormat === 'a4'
                  ? 'Print A4 tax invoice'
                  : `Print ${posPrefs.paperWidth} thermal receipt directly`
              }
            >
              <Printer className="size-4 shrink-0" />
              <span>{posPrefs.defaultPrintFormat === 'a4' ? 'Print A4' : 'Print Slip'}</span>
            </Button>
            <Button
              type="button"
              onClick={onNextSale}
              className="w-full h-10.5 text-xs sm:text-sm font-bold gap-1.5 cursor-pointer shadow-xs active:scale-98"
            >
              Next Sale (Esc)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
