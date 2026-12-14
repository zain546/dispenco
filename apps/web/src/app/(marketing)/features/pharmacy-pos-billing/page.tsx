import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Zap, Printer, WifiOff, ShoppingBag, CheckCircle2 } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import {
  buildBreadcrumbSchema,
  buildSoftwareApplicationSchema,
  MarketingBreadcrumb,
  PublicPage,
  publicPageMetadata,
  serializeJsonLd,
} from '@/components/marketing/public-page';
import { marketingConfig } from '@/components/marketing/config';

const pagePath = '/features/pharmacy-pos-billing';
const title = 'Pharmacy POS & Billing Software Pakistan';
const description =
  'High-speed barcode pharmacy POS software in Pakistan. Bill in seconds with F2 search, print 58mm/80mm thermal receipts, and keep selling even when offline.';
const baseMetadata = publicPageMetadata(title, description, pagePath);

export const metadata: Metadata = {
  ...baseMetadata,
  keywords: [
    'pharmacy POS billing software',
    'medical store POS Pakistan',
    'offline pharmacy POS',
    'thermal receipt pharmacy software',
  ],
};

export default function PharmacyPosBillingPage() {
  const highlights = [
    {
      title: '5-Second Rapid Barcode Billing',
      description:
        'Designed specifically for peak clinic and hospital rush hours. Scan barcodes or start typing a medicine name — the POS fetches stock, batches, and prices with zero lag.',
      icon: Zap,
    },
    {
      title: 'Works with Any Thermal Printer & Scanner',
      description:
        'Seamless compatibility with standard 1D/2D USB or Bluetooth barcode scanners, and all 58mm & 80mm thermal receipt printers without needing proprietary drivers.',
      icon: Printer,
    },
    {
      title: 'Offline POS Billing Resilience',
      description:
        'Never let load-shedding or internet disconnects halt your sales counter. Dispenco queues transactions locally in your browser and syncs automatically when reconnected.',
      icon: WifiOff,
    },
    {
      title: 'Item Returns & Proportional Discounts',
      description:
        'Process single-item medicine returns against past receipt numbers with automated proportional refund calculations and stock restoration.',
      icon: ShoppingBag,
    },
  ];

  const jsonLd = serializeJsonLd([
    buildSoftwareApplicationSchema({
      path: pagePath,
      description,
      featureList: highlights.map((item) => item.title),
    }),
    buildBreadcrumbSchema([
      { name: 'Home', href: '/' },
      { name: 'Pharmacy POS Billing', href: pagePath },
    ]),
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PublicPage
        eyebrow="Counter Operations & POS"
        title="High-Speed Point of Sale Built for Busy Pakistani Pharmacies"
        description="Long customer queues during evening doctor hours require a POS that is lightning-fast, keyboard-driven, and resilient against internet outages."
        breadcrumb={
          <MarketingBreadcrumb
            items={[{ name: 'Home', href: '/' }, { name: 'Pharmacy POS Billing' }]}
          />
        }
        compactHeader
      >
        <div className="space-y-16">
          {/* Features Grid */}
          <div className="grid gap-8 md:grid-cols-2">
            {highlights.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8"
              >
                <div className="mb-4 inline-flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <item.icon className="size-6" aria-hidden="true" />
                </div>
                <h2 className="mb-2 text-xl font-semibold">{item.title}</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </div>

          {/* Counter Speed Benefits */}
          <div className="rounded-3xl border border-border/80 bg-muted/40 p-8 sm:p-12">
            <h2 className="mb-6 text-2xl font-bold tracking-tight sm:text-3xl">
              Engineered for the Real-World Pharmacy Counter
            </h2>
            <div className="grid gap-6 md:grid-cols-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <CheckCircle2
                    className="size-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  100% Keyboard-Friendly
                </div>
                <p className="text-sm text-muted-foreground">
                  Speed up billing with keyboard shortcuts. Add items, apply bill discounts, and print without reaching for the mouse.
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <CheckCircle2
                    className="size-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  Professional Receipts
                </div>
                <p className="text-sm text-muted-foreground">
                  Print crisp receipts featuring your pharmacy name, phone number, batch numbers, and expiry dates.
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <CheckCircle2
                    className="size-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  Multi-Payment Support
                </div>
                <p className="text-sm text-muted-foreground">
                  Accept Cash, Debit/Credit Card, EasyPaisa, JazzCash, or record transactions directly to a customer&apos;s Khata.
                </p>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap gap-4 border-t border-border/60 pt-6 text-sm font-medium">
              <Link href="/pharmacy-pos-software-pakistan" className="marketing-text-link text-primary">
                Full Pharmacy POS Overview
              </Link>
              <Link
                href="/blog/migrate-pharmacy-inventory-excel-to-pos"
                className="marketing-text-link text-primary"
              >
                Import Stock from Excel Guide
              </Link>
              <Link href="/#pricing" className="marketing-text-link text-muted-foreground hover:text-foreground">
                View Pricing (PKR {new Intl.NumberFormat('en-PK').format(STARTER_PLAN.monthlyPkr)}/mo)
              </Link>
            </div>
          </div>

          {/* CTA Strip */}
          <div className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-primary px-8 py-10 text-primary-foreground sm:flex-row sm:px-12">
            <div className="space-y-1 text-center sm:text-left">
              <h2 className="text-xl font-bold sm:text-2xl">Upgrade your counter speed today</h2>
              <p className="text-sm text-primary-foreground/80">
                Only PKR {new Intl.NumberFormat('en-PK').format(STARTER_PLAN.monthlyPkr)}/month after a{' '}
                {STARTER_PLAN.trialDays}-day free trial with full barcode &amp; offline POS capabilities.
              </p>
            </div>
            <Link
              href={marketingConfig.trialHref}
              className="inline-flex items-center gap-2 rounded-xl bg-background px-6 py-3 text-sm font-semibold text-foreground shadow-sm transition hover:bg-background/90"
            >
              Start Free Trial
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </PublicPage>
    </>
  );
}
