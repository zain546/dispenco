import type { Metadata } from 'next';
import { AlertTriangle, CalendarCheck, RotateCcw, ShieldCheck } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import {
  CommercialLandingPage,
  type CommercialLandingConfig,
} from '@/components/marketing/commercial-landing-page';
import { publicPageMetadata } from '@/components/marketing/public-page';

const pagePath = '/medicine-expiry-tracking-software';
const monthlyPkr = new Intl.NumberFormat('en-PK').format(STARTER_PLAN.monthlyPkr);
const title = 'Medicine Batch Number Tracking & Expiry Software';
const description =
  'Medicine batch number tracking and FEFO expiry software for Pakistani pharmacies. Monitor the 180-day expiry queue, manage returns, and reduce dead stock.';
const baseMetadata = publicPageMetadata(title, description, pagePath);

export const metadata: Metadata = {
  ...baseMetadata,
  keywords: [
    'medicine batch number tracking',
    'Medicine Expiry Tracking Software',
    'FEFO batch tracking pharmacy software',
    'pharmacy dead stock software Pakistan',
    'near expiry medicine alerts',
    'medical store batch management',
  ],
  openGraph: {
    ...baseMetadata.openGraph,
    locale: 'en_PK',
  },
};

const config: CommercialLandingConfig = {
  path: pagePath,
  preview: 'expiry',
  eyebrow: 'Medicine Expiry Tracking Software',
  title: 'Stop Dead-Stock Losses with Automated FEFO Batch & Expiry Tracking',
  description:
    'Prioritize nearest-expiry batches automatically at the counter, monitor your 180-day expiry warning queue, and recover value through timely supplier returns.',
  quickAnswer:
    `Dispenco provides medicine batch number tracking for Pakistani pharmacies through automated FEFO (First-Expired, First-Out) selection. At each sale, the POS prioritizes the earliest valid batch, flags upcoming expiries in a 180-day warning queue, and records distributor returns. Start with a ${STARTER_PLAN.trialDays}-day free trial, then PKR ${monthlyPkr}/month.`,
  highlightsHeading: 'Medicine Batch Number Tracking for Pharmacies',
  highlights: [
    {
      title: 'Automated FEFO Batch Dispensing',
      description:
        'Instead of manually checking strips on the shelf, Dispenco enforces First-Expired, First-Out at billing time so older valid batches leave your pharmacy before newer deliveries.',
      icon: CalendarCheck,
    },
    {
      title: '180-Day FEFO Expiry Warning Queue',
      description:
        'Spot expiring medicines early in one configurable expiry warning queue (default 180 days) so you can return near-expiry batches to distributors before cut-off deadlines.',
      icon: AlertTriangle,
    },
    {
      title: 'Distributor & Supplier Return Tracking',
      description:
        'Log near-expiry stock returns back to pharmaceutical distributors before cut-off deadlines, keeping supplier balances and credit adjustments accurate.',
      icon: RotateCcw,
    },
    {
      title: 'Audited Dead-Stock Write-Offs',
      description:
        'When a batch cannot be returned, record audited expiry write-offs with clear cost attribution so inventory counts and net profit reports stay accurate.',
      icon: ShieldCheck,
    },
  ],
  comparisonHeading: 'Manual Shelf Checks vs. Dispenco FEFO Tracking',
  comparisonSubtitle:
    'Eliminate surprise expired cartons at the back of the rack with structured batch visibility.',
  legacyColumnLabel: 'Manual Registers / Non-Batch Billing',
  comparisonRows: [
    {
      criterion: 'Dispensing Order',
      legacy: 'Staff grab whichever box is closest on the shelf',
      dispenco: 'Automated FEFO prioritization selects nearest-expiry valid batch',
    },
    {
      criterion: 'Near-Expiry Visibility',
      legacy: 'Discovered only during annual physical stock counts',
      dispenco: 'Single FEFO Expiry Warning Queue highlighting upcoming expiries (default 180 days)',
    },
    {
      criterion: 'Distributor Returns',
      legacy: 'Missed distributor return deadlines and lost credit',
      dispenco: 'Early return tracking linked directly to supplier ledger balances',
    },
    {
      criterion: 'Batch Cost & Import',
      legacy: 'Flat average pricing; tedious manual batch entry',
      dispenco: `Batch-level purchase cost + Excel/CSV import · ${STARTER_PLAN.trialDays}-day free trial, PKR ${monthlyPkr}/mo`,
    },
  ],
  benefitsHeading: 'Protect Margins Across Every Shelf & Rack',
  benefits: [
    {
      title: 'Zero Expired Medicine Sold',
      description:
        'Separate expired stock from sellable inventory so counter staff never accidentally dispense an expired strip or syrup.',
    },
    {
      title: 'Batch-Level Margin Accuracy',
      description:
        'Distributor prices change frequently in Pakistan—Dispenco tracks exact purchase cost per batch for true gross profit analytics.',
    },
    {
      title: 'Import Batches via Excel/CSV',
      description:
        'Upload your existing medicine catalog with batch numbers, expiry dates, and rack locations in minutes.',
    },
  ],
  faqs: [
    {
      question: 'How does FEFO (First-Expired, First-Out) work at the POS counter?',
      answer:
        'When a cashier scans or selects a medicine, Dispenco automatically prioritizes the active batch with the earliest expiry date so older stock is sold first without slowing down billing.',
    },
    {
      question: 'How early does Dispenco warn me about expiring medicines?',
      answer:
        'Dispenco surfaces upcoming expiries in a unified FEFO Expiry Warning Queue (defaulting to a 180-day window) alongside depletion estimates and expiry risk forecasting.',
    },
    {
      question: 'Can I track medicines returned to pharmaceutical suppliers?',
      answer:
        'Yes. You can log returns against suppliers and purchase orders so your inventory levels and supplier payable balances update together automatically.',
    },
    {
      question: 'What is the pricing and can I test with my real stock list?',
      answer:
        `You get a ${STARTER_PLAN.trialDays}-day free trial (PKR ${STARTER_PLAN.trialPricePkr} for the first month, no card required), followed by PKR ${monthlyPkr}/month on the Starter plan. You can import your stock and batches via Excel/CSV right away.`,
    },
  ],
  relatedLinks: [
    {
      title: 'Pharmacy POS Software in Pakistan',
      description: 'Pair FEFO batches with F2 rapid search, thermal receipts, and offline POS queuing.',
      href: '/pharmacy-pos-software-pakistan',
    },
    {
      title: 'Medical Store Khata Software',
      description: 'Track customer credit, partial repayments, and supplier balances cleanly.',
      href: '/medical-store-khata-software',
    },
    {
      title: 'Multi-Store Pharmacy Software',
      description: 'Transfer slow-moving batches between branches before they expire.',
      href: '/multi-store-pharmacy-software',
    },
    {
      title: 'FEFO Expiry Playbook (Blog)',
      description: 'Why FIFO fails pharmacies and how the 180-day FEFO expiry queue prevents expiry loss.',
      href: '/blog/reduce-medicine-expiry-loss-fefo',
    },
  ],
  ctaTitle: 'Stop losing profit to expired stock',
  ctaDescription: `Start your ${STARTER_PLAN.trialDays}-day free trial (PKR ${STARTER_PLAN.trialPricePkr}) and import your batch catalog via Excel/CSV—then PKR ${monthlyPkr}/month.`,
  schemaFeatures: [
    'Automated FEFO batch prioritization',
    '180-day FEFO expiry warning queue and risk alerts',
    'Supplier return tracking and balance adjustments',
    'Audited expired stock write-offs',
    'Excel and CSV batch catalog import',
  ],
};

export default function MedicineExpiryTrackingSoftwarePage() {
  return <CommercialLandingPage config={config} />;
}
