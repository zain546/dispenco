import type { Metadata } from 'next';
import { BookOpen, CreditCard, FileText, Wallet } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import {
  CommercialLandingPage,
  type CommercialLandingConfig,
} from '@/components/marketing/commercial-landing-page';
import { publicPageMetadata } from '@/components/marketing/public-page';

const pagePath = '/medical-store-khata-software';
const title = 'Medical Store Khata & Credit Software';
const description =
  'Digital medical store Khata and credit software in Pakistan. Track customer partial payments, supplier balances, and Safepay PKR billing easily.';
const baseMetadata = publicPageMetadata(title, description, pagePath);

export const metadata: Metadata = {
  ...baseMetadata,
  keywords: [
    'Medical Store Khata & Credit Software',
    'pharmacy khata software Pakistan',
    'medical store udhaar ledger',
    'pharmacy supplier balance software',
    'digital khata for pharmacy',
  ],
  openGraph: {
    ...baseMetadata.openGraph,
    locale: 'en_PK',
  },
};

const config: CommercialLandingConfig = {
  path: pagePath,
  preview: 'khata',
  eyebrow: 'Medical Store Khata & Credit Software',
  title: 'Replace Paper Udhaar Registers with a Clear Digital Pharmacy Khata',
  description:
    'Record customer credit sales at checkout, log partial repayments, reconcile distributor purchase invoices and supplier balances, and manage PKR billing via Safepay.',
  quickAnswer:
    'Dispenco is a medical store Khata and credit software for pharmacies in Pakistan that replaces handwritten udhaar registers with a live digital ledger. Credit sales, partial customer repayments, distributor purchase invoices, and supplier balances update automatically in one place. Free for 30 days (PKR 0), then PKR 1,500/month via Safepay.',
  highlightsHeading: 'Every Rupee Accounted For—Customers & Suppliers',
  highlights: [
    {
      title: 'Digital Customer Khata Ledger',
      description:
        'Link regular patients and family accounts by name or phone number. Every credit sale at the POS posts directly to their running Khata balance with itemized receipt references.',
      icon: BookOpen,
    },
    {
      title: 'Partial Payments & Clear History',
      description:
        'Record full or partial cash/digital repayments anytime. Dispenco keeps a chronological audit trail of every debit and payment so there are zero disputes at month-end.',
      icon: Wallet,
    },
    {
      title: 'Purchase Invoices & Supplier Balances',
      description:
        'Log distributor purchase deliveries, track unpaid supplier balances, and reconcile returns in one connected ledger without maintaining separate Excel files.',
      icon: FileText,
    },
    {
      title: 'Transparent PKR Billing via Safepay',
      description:
        'Dispenco’s own subscription runs cleanly in PKR through Safepay digital payments—no USD forex surprises or credit card required for your 30-day free trial.',
      icon: CreditCard,
    },
  ],
  comparisonHeading: 'Paper Khata Notebook vs. Dispenco Digital Khata',
  comparisonSubtitle:
    'Stop losing money to illegible pages, forgotten entries, and mismatched distributor statements.',
  legacyColumnLabel: 'Paper Register / Separate Khata App',
  comparisonRows: [
    {
      criterion: 'Credit Sales Entry',
      legacy: 'Written twice (bill slip + Khata register)',
      dispenco: 'Posted automatically to customer Khata directly from POS checkout',
    },
    {
      criterion: 'Partial Repayments',
      legacy: 'Crossed-out totals with calculation mistakes',
      dispenco: 'Exact running balance with date-stamped partial payment history',
    },
    {
      criterion: 'Supplier & Purchase Ledger',
      legacy: 'Loose paper invoices and unverified distributor dues',
      dispenco: 'Connected purchase invoices, returns, and supplier payable balances',
    },
    {
      criterion: 'Pricing & Onboarding',
      legacy: 'Disconnected apps or manual bookkeeping',
      dispenco: `Excel/CSV catalog import · 30-day free trial (PKR 0), then PKR 1,500/mo`,
    },
  ],
  benefitsHeading: 'Built for Community Pharmacies & Distributor Accounts',
  benefits: [
    {
      title: 'Zero Forgotten Entries',
      description:
        'During busy evening hours, credit sales go straight from the POS tender screen into the customer ledger—no manual copying later.',
    },
    {
      title: 'Protected Audit Trail',
      description:
        'Counter staff cannot silently erase past Khata entries; every charge and repayment stays timestamped for the store owner.',
    },
    {
      title: 'Simple PKR Subscription',
      description:
        'Try everything free for 30 days (PKR 0), import your stock via Excel/CSV, and pay PKR 1,500/month locally via Safepay.',
    },
  ],
  faqs: [
    {
      question: 'Can I record partial payments on a customer’s Khata balance?',
      answer:
        'Yes. You can record partial or full repayments in cash or digital payment modes anytime, and Dispenco automatically deducts the amount and logs the payment history.',
    },
    {
      question: 'Does Dispenco also track distributor purchase invoices and supplier balances?',
      answer:
        'Yes. Every purchase order received updates your medicine stock batches as well as the distributor’s payable balance, alongside any supplier returns.',
    },
    {
      question: 'How does Safepay work for Dispenco subscription billing?',
      answer:
        'After your 30-day free trial (PKR 0, no credit card needed), you can pay the PKR 1,500/month Starter plan securely in PKR through Safepay using Pakistani debit/credit cards or mobile wallets.',
    },
    {
      question: 'Can I migrate my products from Excel while setting up Khata?',
      answer:
        'Yes. Dispenco includes an Excel/CSV catalog import template so you can bring in your medicines, prices, and opening batches quickly.',
    },
  ],
  relatedLinks: [
    {
      title: 'Pharmacy POS Software in Pakistan',
      description: 'Post Khata sales directly from F2 rapid barcode checkout and offline POS.',
      href: '/pharmacy-pos-software-pakistan',
    },
    {
      title: 'Medicine Expiry Tracking Software',
      description: 'Connect supplier returns for near-expiry stock directly to supplier balances.',
      href: '/medicine-expiry-tracking-software',
    },
    {
      title: 'Multi-Store Pharmacy Software',
      description: 'Keep separate store ledgers with one clear owner overview across branches.',
      href: '/multi-store-pharmacy-software',
    },
    {
      title: 'Replacing Paper Khata (Blog)',
      description: 'Step-by-step rollout for moving regular customers from paper notebooks to digital Khata.',
      href: '/blog/replace-paper-khata-digital-pharmacy-ledger',
    },
  ],
  ctaTitle: 'Retire your paper Khata register for good',
  ctaDescription: `Start your ${STARTER_PLAN.trialDays}-day free trial (PKR ${STARTER_PLAN.trialPricePkr}, no card required). Continue for PKR 1,500/month via Safepay.`,
  schemaFeatures: [
    'Digital customer Khata and credit ledger',
    'Partial repayment tracking and audit history',
    'Purchase invoice and supplier balance management',
    'POS credit checkout integration',
    'Safepay PKR digital subscription billing',
  ],
};

export default function MedicalStoreKhataSoftwarePage() {
  return <CommercialLandingPage config={config} />;
}
