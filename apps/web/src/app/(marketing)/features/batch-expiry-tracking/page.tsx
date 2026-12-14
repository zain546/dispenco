import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, AlertTriangle, CalendarCheck, ShieldCheck, BarChart3, CheckCircle2 } from 'lucide-react';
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

const pagePath = '/features/batch-expiry-tracking';
const title = 'Medicine Expiry Tracking for Pharmacies';
const description =
  'Automated FEFO batch and expiry tracking software for Pakistani pharmacies. Catch near-expiry medicines early, manage supplier returns, and prevent dead stock.';
const baseMetadata = publicPageMetadata(title, description, pagePath);

export const metadata: Metadata = {
  ...baseMetadata,
  keywords: [
    'medicine expiry tracking software',
    'FEFO batch tracking pharmacy',
    'medicine batch number tracking',
    'near expiry alert pharmacy Pakistan',
  ],
};

export default function BatchExpiryTrackingPage() {
  const highlights = [
    {
      title: 'Automated FEFO Dispensing',
      description:
        'When selling medicine at the counter, Dispenco automatically selects the batch with the nearest expiry date first (First-Expired, First-Out), ensuring older valid stock leaves your shelves before newer shipments.',
      icon: CalendarCheck,
    },
    {
      title: 'Early Distributor Return Warnings',
      description:
        'Get clear 13, 45, 90, and 180-day expiry risk watchlists so you can return near-expiry medicines to pharmaceutical distributors within return policy deadlines without losing money.',
      icon: AlertTriangle,
    },
    {
      title: 'Audited Expired Stock Write-Offs',
      description:
        'Maintain a tamper-proof regulatory audit trail. Write off expired batches cleanly while automatically recording cost impacts in your pharmacy profit & loss reports.',
      icon: ShieldCheck,
    },
    {
      title: 'Batch-Specific Margin & Cost Tracking',
      description:
        'Track purchase cost fluctuations across distributor batches. Calculate exact gross profit margins per batch when wholesale prices change.',
      icon: BarChart3,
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
      { name: 'Batch & Expiry Tracking', href: pagePath },
    ]),
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PublicPage
        eyebrow="Inventory & Expiry Control"
        title="Stop Medicine Expiry Losses Before They Hit Your Bottom Line"
        description="Expired medicines quietly erode medical store margins. Dispenco replaces manual shelf checks with automated FEFO batch prioritization and timely distributor return alerts."
        breadcrumb={
          <MarketingBreadcrumb
            items={[{ name: 'Home', href: '/' }, { name: 'Batch & Expiry Tracking' }]}
          />
        }
        compactHeader
      >
        <div className="space-y-16">
          {/* Key Features Grid */}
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

          {/* Why Pakistani Pharmacies Choose Dispenco */}
          <div className="rounded-3xl border border-border/80 bg-muted/40 p-8 sm:p-12">
            <h2 className="mb-6 text-2xl font-bold tracking-tight sm:text-3xl">
              Why FEFO Expiry Tracking Is Vital For Pakistani Medical Stores
            </h2>
            <div className="grid gap-6 md:grid-cols-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <CheckCircle2
                    className="size-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  Zero Expired Medicine at Counter
                </div>
                <p className="text-sm text-muted-foreground">
                  Eliminate the risk of mistakenly dispensing an expired syrup or tablet to a patient.
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <CheckCircle2
                    className="size-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  Distributor Return Recovery
                </div>
                <p className="text-sm text-muted-foreground">
                  Identify near-expiry batches 90 days in advance so you can claim distributor credit or replacement on time.
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <CheckCircle2
                    className="size-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  Physical Audit Ready
                </div>
                <p className="text-sm text-muted-foreground">
                  Export instant stock taking sheets grouped by shelf location, rack number, and batch expiry.
                </p>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap gap-4 border-t border-border/60 pt-6 text-sm font-medium">
              <Link href="/medicine-expiry-tracking-software" className="marketing-text-link text-primary">
                Full FEFO Expiry Overview
              </Link>
              <Link href="/blog/reduce-medicine-expiry-loss-fefo" className="marketing-text-link text-primary">
                Read the FEFO Playbook
              </Link>
              <Link href="/#pricing" className="marketing-text-link text-muted-foreground hover:text-foreground">
                View Pricing (PKR {new Intl.NumberFormat('en-PK').format(STARTER_PLAN.monthlyPkr)}/mo)
              </Link>
            </div>
          </div>

          {/* CTA Strip */}
          <div className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-primary px-8 py-10 text-primary-foreground sm:flex-row sm:px-12">
            <div className="space-y-1 text-center sm:text-left">
              <h2 className="text-xl font-bold sm:text-2xl">Ready to protect your pharmacy inventory?</h2>
              <p className="text-sm text-primary-foreground/80">
                Start your {STARTER_PLAN.trialDays}-day free trial today (then PKR{' '}
                {new Intl.NumberFormat('en-PK').format(STARTER_PLAN.monthlyPkr)}/month) with Excel/CSV stock import.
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
