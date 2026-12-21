import { STARTER_PLAN } from '@dispenco/types';
import { marketingConfig } from '@/components/marketing/config';
import { resolveBrandPrimaryHex } from '@/lib/brand-colors';
import { escapeHtml, printHtmlInIframe } from '@/lib/print-html';
import type { SubscriptionInfo } from '../services/billing-api';

type BillingInvoice = NonNullable<SubscriptionInfo['invoices']>[number];

function formatInvoiceDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-PK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function buildSubscriptionInvoiceHtml(
  inv: BillingInvoice,
  planName: string,
  pharmacyName: string,
  ownerEmail: string,
): string {
  const formattedAmount = `${STARTER_PLAN.currency} ${inv.amount.toLocaleString('en-PK')}`;
  const coverage = `${formatInvoiceDate(inv.billingPeriodStart)} – ${formatInvoiceDate(inv.billingPeriodEnd)}`;
  const brandPrimary = resolveBrandPrimaryHex();

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Invoice ${escapeHtml(inv.invoiceNumber)} — Dispenco</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 32px; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${brandPrimary}; padding-bottom: 16px; margin-bottom: 24px; }
      .brand { font-size: 22px; font-weight: 700; color: ${brandPrimary}; }
      .muted { color: #6b7280; font-size: 12px; }
      .badge { display: inline-block; padding: 3px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; border: 1px solid #059669; color: #047857; background: #ecfdf5; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
      th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e5e7eb; }
      th { background: #f9fafb; font-size: 11px; text-transform: uppercase; color: #6b7280; }
      .right { text-align: right; }
      .total { font-size: 16px; font-weight: 700; }
      .footer { margin-top: 40px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 11px; color: #6b7280; }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="brand">Dispenco</div>
        <div class="muted">${escapeHtml(marketingConfig.url)} • ${escapeHtml(marketingConfig.email)}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:18px;font-weight:700">SUBSCRIPTION INVOICE</div>
        <div class="muted" style="font-family:monospace">${escapeHtml(inv.invoiceNumber)}</div>
        <div style="margin-top:6px"><span class="badge">${escapeHtml(inv.status)}</span></div>
      </div>
    </div>
    <div class="grid">
      <div>
        <div class="muted">BILLED TO</div>
        <div style="font-weight:600;margin-top:4px">${escapeHtml(pharmacyName)}</div>
        <div class="muted">${escapeHtml(ownerEmail)}</div>
      </div>
      <div style="text-align:right">
        <div class="muted">DATE PAID</div>
        <div style="font-weight:600;margin-top:4px">${escapeHtml(formatInvoiceDate(inv.paidAt || inv.createdAt))}</div>
        <div class="muted">Coverage: ${escapeHtml(coverage)}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th>Billing Period</th>
          <th class="right">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Dispenco ${escapeHtml(planName)} Plan</td>
          <td>${escapeHtml(coverage)}</td>
          <td class="right">${escapeHtml(formattedAmount)}</td>
        </tr>
        <tr>
          <td colspan="2" class="right total">Total Paid</td>
          <td class="right total">${escapeHtml(formattedAmount)}</td>
        </tr>
      </tbody>
    </table>
    <div class="footer">
      Thank you for running your pharmacy with Dispenco. For billing support contact ${escapeHtml(marketingConfig.email)}.
    </div>
  </body>
</html>`;
}

export function printSubscriptionInvoice(
  inv: BillingInvoice,
  planName: string,
  pharmacyName: string,
  ownerEmail: string,
): boolean {
  const html = buildSubscriptionInvoiceHtml(inv, planName, pharmacyName, ownerEmail);
  return printHtmlInIframe(html);
}
