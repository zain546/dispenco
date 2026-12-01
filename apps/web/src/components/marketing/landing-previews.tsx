import {
  ArrowDownUp,
  ArrowRight,
  Check,
  ChevronRight,
  Search,
  Store,
} from 'lucide-react';
import { SpotlightCard } from './spotlight-card';

export type LandingPreviewKind = 'pos' | 'expiry' | 'khata' | 'multi-store';

function PosHeroPreview() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-border/80 bg-background/95 text-xs"
      role="img"
      aria-label="Sample Dispenco POS receipt preview with F2 search and PKR 1,180 total"
    >
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <span className="font-semibold">
          New sale <span className="ml-1.5 font-mono font-normal text-muted-foreground">#1042</span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
          <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Scanner &amp; offline ready
        </span>
      </div>
      <div className="p-3.5">
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-muted-foreground">
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="flex-1 truncate">Search brand, salt, or scan barcode</span>
          <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            F2
          </kbd>
        </div>
        <div className="mt-2.5 divide-y">
          {[
            { name: 'Panadol 500mg', qty: '2 × 60 · Batch PAN-2501', price: '120' },
            { name: 'Augmentin 625mg', qty: '1 × 820 · Batch AUG-2411', price: '820' },
            { name: 'Brufen 400mg', qty: '1 × 240 · Batch BRF-2501', price: '240' },
          ].map((item) => (
            <div key={item.name} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">{item.name}</p>
                <p className="truncate text-[11px] text-muted-foreground tabular-nums">{item.qty}</p>
              </div>
              <span className="shrink-0 font-medium tabular-nums">PKR {item.price}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between rounded-lg bg-primary px-3 py-2.5 text-primary-foreground">
          <span className="flex items-center gap-1.5 font-medium">
            <Check className="size-3.5" aria-hidden="true" />
            Complete sale (F9)
          </span>
          <span className="font-semibold tabular-nums">
            PKR 1,180 <ChevronRight className="ml-0.5 inline size-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </div>
  );
}

function ExpiryHeroPreview() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-border/80 bg-background/95 text-xs"
      role="img"
      aria-label="Sample FEFO Expiry Watchlist showing 13-day, 45-day, and 90-day batch alerts"
    >
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <span className="font-semibold">FEFO Expiry Watch</span>
        <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
          3 batches tracked
        </span>
      </div>
      <div className="divide-y px-4">
        {[
          {
            name: 'Augmentin 625mg',
            batch: 'AUG-2411 · 24 packs · Return eligible',
            badge: '13 days left',
            tone: 'text-amber-600 dark:text-amber-400',
            bar: 'w-4/5 bg-amber-500/80',
          },
          {
            name: 'Glucophage 500mg',
            batch: 'GLU-2412 · 18 packs · Rack B-04',
            badge: '45 days left',
            tone: 'text-primary dark:text-chart-1',
            bar: 'w-1/2 bg-primary/75',
          },
          {
            name: 'Brufen 400mg',
            batch: 'BRF-2501 · 12 packs · Rack C-02',
            badge: '90+ days',
            tone: 'text-muted-foreground',
            bar: 'w-1/3 bg-foreground/30',
          },
        ].map((item) => (
          <div key={item.name} className="py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">{item.name}</span>
              <span className={`text-[11px] font-medium tabular-nums ${item.tone}`}>
                {item.badge}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{item.batch}</p>
            <div className="mt-2 h-1.5 rounded-full bg-muted">
              <div className={`${item.bar} h-1.5 rounded-full`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function KhataHeroPreview() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-border/80 bg-background/95 text-xs"
      role="img"
      aria-label="Sample digital Khata ledger preview with customer balances and partial repayments"
    >
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <span className="font-semibold">Digital Khata &amp; Balances</span>
        <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary dark:text-chart-1">
          Auto-synced
        </span>
      </div>
      <div className="divide-y px-4">
        {[
          {
            name: 'Tariq Mehmood',
            meta: 'Partial payment · PKR 2,000 received',
            amount: 'PKR 4,850 due',
            tone: 'text-amber-600 dark:text-amber-400',
          },
          {
            name: 'Amina Bibi',
            meta: 'POS credit bill #1038 · 2 items',
            amount: 'PKR 1,200 due',
            tone: 'text-foreground',
          },
          {
            name: 'Al-Madina Distributors',
            meta: 'Purchase invoice #PO-884 · Supplier',
            amount: 'PKR 32,400',
            tone: 'text-muted-foreground',
          },
        ].map((row) => (
          <div key={row.name} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{row.name}</p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{row.meta}</p>
            </div>
            <span className={`shrink-0 font-semibold tabular-nums ${row.tone}`}>{row.amount}</span>
          </div>
        ))}
      </div>
      <div className="border-t bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
        Subscription billing in PKR via Safepay
      </div>
    </div>
  );
}

function MultiStoreHeroPreview() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-border/80 bg-background/95 text-xs"
      role="img"
      aria-label="Sample multi-store pharmacy dashboard showing Main Store to Branch 02 stock transfer and branch sales comparison"
    >
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Store className="size-3.5 text-primary" aria-hidden="true" />
          Chain Overview
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
          <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />2 branches live
        </span>
      </div>
      <div className="space-y-3 p-3.5">
        {/* Inter-store transfer */}
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-medium text-primary dark:text-chart-1">
              <ArrowDownUp className="size-3" aria-hidden="true" />
              Inter-store transfer #TRF-204
            </span>
            <span>Dispatched</span>
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 font-semibold text-foreground">
            Main Store
            <ArrowRight className="size-3 text-muted-foreground" aria-hidden="true" />
            Branch 02
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
            Augmentin 625mg · 40 packs · Batch AUG-2411
          </p>
        </div>

        {/* Branch Sales Comparison */}
        <div className="divide-y rounded-lg border bg-card/70 px-3">
          {[
            { branch: 'Main Store', margin: '21.4% margin', sales: 'PKR 48,250' },
            { branch: 'Branch 02', margin: '19.8% margin', sales: 'PKR 31,900' },
          ].map((row) => (
            <div key={row.branch} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <p className="font-medium text-foreground">{row.branch}</p>
                <p className="text-[11px] text-muted-foreground tabular-nums">{row.margin}</p>
              </div>
              <span className="font-semibold text-foreground tabular-nums">{row.sales}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LandingHeroPreview({ kind }: { kind: LandingPreviewKind }) {
  return (
    <SpotlightCard standalone className="overflow-hidden border-border/80 bg-card p-3 sm:p-4">
      {kind === 'pos' && <PosHeroPreview />}
      {kind === 'expiry' && <ExpiryHeroPreview />}
      {kind === 'khata' && <KhataHeroPreview />}
      {kind === 'multi-store' && <MultiStoreHeroPreview />}
      <p className="mt-2.5 text-center text-[11px] text-muted-foreground">
        Illustrative preview of live Dispenco workspace records
      </p>
    </SpotlightCard>
  );
}
