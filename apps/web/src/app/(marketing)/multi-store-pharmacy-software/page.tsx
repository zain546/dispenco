import type { Metadata } from 'next';
import { ArrowLeftRight, ChartNoAxesCombined, EyeOff, Store } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import {
  CommercialLandingPage,
  type CommercialLandingConfig,
} from '@/components/marketing/commercial-landing-page';
import { publicPageMetadata } from '@/components/marketing/public-page';

const pagePath = '/multi-store-pharmacy-software';
const title = 'Multi-Store Pharmacy Management Software';
const description =
  'Multi-store pharmacy management software in Pakistan. Track Main Store to Branch 02 stock transfers and live mobile profit margins in one view.';
const baseMetadata = publicPageMetadata(title, description, pagePath);

export const metadata: Metadata = {
  ...baseMetadata,
  keywords: [
    'Multi-Store Pharmacy Management Software',
    'pharmacy chain software Pakistan',
    'inter-store stock transfer pharmacy',
    'multi branch medical store software',
    'pharmacy profit margin analytics',
  ],
  openGraph: {
    ...baseMetadata.openGraph,
    locale: 'en_PK',
  },
};

const config: CommercialLandingConfig = {
  path: pagePath,
  preview: 'multi-store',
  eyebrow: 'Multi-Store Pharmacy Management Software',
  title: 'Run Every Pharmacy Branch from One Clear Owner Dashboard',
  description:
    'Switch between outlets in a click, dispatch batch-tracked stock transfers from Main Store to Branch 02, and check real-time sales, profit, and margins from your phone.',
  quickAnswer:
    'Dispenco is a multi-store pharmacy management software built for growing medical store chains in Pakistan. Owners monitor all branches from one organization view, transfer batch-tracked medicines from Main Store to Branch 02, control staff access with RBAC, and inspect real-time mobile profit analytics. Start with a 30-day free trial (PKR 0), then PKR 1,500/month.',
  highlightsHeading: 'Centralized Control Across Every Branch',
  highlights: [
    {
      title: 'One-Click Store Switcher & Chain Overview',
      description:
        'Toggle between individual branches or inspect an organization-wide overview comparing daily sales, gross profit, and stock health across every outlet.',
      icon: Store,
    },
    {
      title: 'Inter-Store Stock Transfers (Main Store → Branch 02)',
      description:
        'Dispatch medicines between your warehouse or Main Store and secondary branches with full request, dispatch, and receive tracking that preserves batch numbers and expiry dates.',
      icon: ArrowLeftRight,
    },
    {
      title: 'Real-Time Mobile Profit & Margin Analytics',
      description:
        'Check today’s sales, batch-calculated net profit, margin percentages, and branch comparisons right from your phone—even when you are away from the counter.',
      icon: ChartNoAxesCombined,
    },
    {
      title: 'Role Permissions & Counter Privacy Mode (Alt+V)',
      description:
        'Restrict branch staff to their own store and permissions while keeping sensitive profit figures masked on counter screens with Alt+V privacy mode.',
      icon: EyeOff,
    },
  ],
  comparisonHeading: 'Disconnected Branch PCs vs. Dispenco Chain Control',
  comparisonSubtitle:
    'Replace late-night phone calls and WhatsApp spreadsheets with live multi-branch visibility.',
  legacyColumnLabel: 'Separate Branch PCs / WhatsApp Reports',
  comparisonRows: [
    {
      criterion: 'Branch Reporting',
      legacy: 'Wait for cashiers to message daily totals at closing time',
      dispenco: 'Live sales, cost, and profit margin analytics across all stores on mobile',
    },
    {
      criterion: 'Inter-Store Transfers',
      legacy: 'Manual paper challans; batches and stock counts go out of sync',
      dispenco: 'Tracked Main Store → Branch 02 dispatch & receive workflow with batch history',
    },
    {
      criterion: 'Staff Access Control',
      legacy: 'Shared logins or full admin access at every counter',
      dispenco: 'Role-based permissions (RBAC) per branch + Alt+V counter privacy mode',
    },
    {
      criterion: 'Rollout & Pricing',
      legacy: 'VPNs, local servers, or expensive enterprise contracts',
      dispenco: `Excel/CSV catalog import · 30-day free trial (PKR 0), Starter PKR 1,500/mo`,
    },
  ],
  benefitsHeading: 'Scale from One Medical Store to a Multi-Branch Chain',
  benefits: [
    {
      title: 'Move Slow Stock Before Expiry',
      description:
        'Spot slow-moving near-expiry batches at one outlet and transfer them to a higher-volume branch before they turn into a loss.',
    },
    {
      title: 'Audit-Ready Branch Accountability',
      description:
        'Every void, return, stock transfer, and Khata entry is logged per branch and staff user for complete owner peace of mind.',
    },
    {
      title: 'Rapid Branch Onboarding',
      description:
        'Upload each outlet’s inventory using our Excel/CSV import template and bring new branches online without weeks of setup.',
    },
  ],
  faqs: [
    {
      question: 'How do inter-store stock transfers work between branches?',
      answer:
        'A branch or manager can request or dispatch stock (such as from Main Store to Branch 02) with exact batch and expiry details. Once received at the destination branch, both stores’ inventory balances update automatically.',
    },
    {
      question: 'Can I view profit margins across all branches from my mobile phone?',
      answer:
        'Yes. Dispenco’s responsive web dashboard includes an organization overview and multi-branch comparison showing revenue, batch cost, net profit, and margin percentage from any mobile browser.',
    },
    {
      question: 'Can I restrict cashiers so they only see their assigned branch?',
      answer:
        'Yes. Role-based access control (RBAC) limits staff access to assigned stores and permitted actions, while Alt+V Counter Privacy Mode hides profit and sales figures on counter screens.',
    },
    {
      question: 'What does it cost to get started with Dispenco?',
      answer:
        'Dispenco offers a 30-day free trial (PKR 0 first month, no credit card required), with the Starter plan at PKR 1,500/month. Contact our team via WhatsApp or the contact page to discuss multi-branch setup.',
    },
  ],
  relatedLinks: [
    {
      title: 'Pharmacy POS Software in Pakistan',
      description: 'Equip every branch counter with F2 rapid search and offline POS resilience.',
      href: '/pharmacy-pos-software-pakistan',
    },
    {
      title: 'Medicine Expiry Tracking Software',
      description: 'Monitor FEFO batches and near-expiry alerts across your store shelves.',
      href: '/medicine-expiry-tracking-software',
    },
    {
      title: 'Medical Store Khata Software',
      description: 'Keep customer credit and distributor supplier ledgers organized per store.',
      href: '/medical-store-khata-software',
    },
    {
      title: '2026 Pharmacy Software Comparison',
      description: 'Compare cloud + offline POS platforms vs. legacy desktop tools and Excel in Pakistan.',
      href: '/blog/best-pharmacy-software-in-pakistan',
    },
  ],
  ctaTitle: 'Bring every pharmacy branch into one view',
  ctaDescription: `Start your ${STARTER_PLAN.trialDays}-day free trial (PKR ${STARTER_PLAN.trialPricePkr}) with Excel/CSV import, or talk with us about multi-branch rollout.`,
  schemaFeatures: [
    'Multi-branch organization dashboard and StoreSwitcher',
    'Inter-store stock transfers with batch and expiry preservation',
    'Real-time mobile sales, cost, and profit margin analytics',
    'Role-based access control (RBAC) and Counter Privacy Mode',
    'Excel and CSV catalog import',
  ],
};

export default function MultiStorePharmacySoftwarePage() {
  return <CommercialLandingPage config={config} />;
}
