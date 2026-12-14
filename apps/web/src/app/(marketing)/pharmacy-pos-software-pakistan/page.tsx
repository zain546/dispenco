import type { Metadata } from 'next';
import { Keyboard, Printer, Search, WifiOff } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import {
  CommercialLandingPage,
  type CommercialLandingConfig,
} from '@/components/marketing/commercial-landing-page';
import { publicPageMetadata } from '@/components/marketing/public-page';

const pagePath = '/pharmacy-pos-software-pakistan';
const monthlyPkr = new Intl.NumberFormat('en-PK').format(STARTER_PLAN.monthlyPkr);
const title = 'Pharmacy Point of Sale System in Pakistan';
const description =
  'Pharmacy point-of-sale system for Pakistani medical stores with barcode billing, F2 search, thermal receipts, and offline sales queuing. Start free today.';
const baseMetadata = publicPageMetadata(title, description, pagePath);

export const metadata: Metadata = {
  ...baseMetadata,
  keywords: [
    'pharmacy point of sale systems',
    'Pharmacy POS Software in Pakistan',
    'medical store billing software Pakistan',
    'offline pharmacy POS',
    'barcode billing software for pharmacy',
    'thermal receipt printer pharmacy software',
  ],
  openGraph: {
    ...baseMetadata.openGraph,
    locale: 'en_PK',
  },
};

const config: CommercialLandingConfig = {
  path: pagePath,
  preview: 'pos',
  eyebrow: 'Pharmacy POS Software in Pakistan',
  title: 'Fast Barcode & Offline Pharmacy POS Built for Peak Counter Rush Hours',
  description:
    'Serve evening clinic queues in seconds with keyboard shortcuts (F2 search), typo-tolerant medicine lookup, 58mm/80mm thermal printing, and offline sales queuing.',
  quickAnswer:
    `Dispenco is a pharmacy point-of-sale system for Pakistani medical stores that supports barcode and F2 medicine search, 58mm/80mm thermal receipts, and offline sales queuing. Counter teams can bill quickly when the internet drops, then automatically sync queued sales after reconnecting. Start with a ${STARTER_PLAN.trialDays}-day free trial before PKR ${monthlyPkr}/month.`,
  highlightsHeading: 'Pharmacy Point of Sale Systems for Pakistani Medical Stores',
  highlights: [
    {
      title: 'Keyboard Shortcuts & F2 Instant Search',
      description:
        'Keep both hands off the mouse during evening rush hours. Press F2 to focus medicine search, F4 to switch payment modes, F8 for cash tender, F9 to complete the sale, and Esc to dismiss modals.',
      icon: Keyboard,
    },
    {
      title: 'Typo-Tolerant Medicine & Formula Search',
      description:
        'Powered by instant fuzzy search, Dispenco finds medicines even if staff mistype a brand or generic salt name—showing exact box/unit prices, shelf rack location, and nearest-expiry batch.',
      icon: Search,
    },
    {
      title: 'Offline POS Resilience (Zero Downtime)',
      description:
        'When PTCL, fiber, or mobile hotspots disconnect, Dispenco queues sales locally in your browser (IndexedDB) using your synced catalog and automatically reconciles them once back online.',
      icon: WifiOff,
    },
    {
      title: 'Barcode Scanners & Thermal Receipt Printers',
      description:
        'Works out of the box with standard USB and Bluetooth 1D/2D barcode scanners plus 58mm and 80mm thermal printers or A4 tax invoice PDFs showing batch numbers and expiry dates.',
      icon: Printer,
    },
  ],
  comparisonHeading: 'Paper & Legacy Billing vs. Dispenco Pharmacy POS',
  comparisonSubtitle:
    'See how a modern cloud + offline-resilient counter workflow compares to handwritten slips and older desktop tools.',
  legacyColumnLabel: 'Paper Slips / Legacy Desktop POS',
  comparisonRows: [
    {
      criterion: 'Counter Search Speed',
      legacy: 'Exact spelling required; slow manual lookup',
      dispenco: 'F2 shortcut + typo-tolerant search by brand, generic, or barcode',
    },
    {
      criterion: 'Internet Drops / Load-Shedding',
      legacy: 'Cloud tools freeze; local PCs risk single-drive data loss',
      dispenco: 'Queues sales locally in IndexedDB and syncs automatically online',
    },
    {
      criterion: 'Hardware & Receipts',
      legacy: 'Proprietary printer drivers or handwritten bills',
      dispenco: 'Standard USB/Bluetooth scanners + 58mm/80mm thermal & A4 PDFs',
    },
    {
      criterion: 'Setup & Pricing',
      legacy: 'Heavy upfront license fees and manual entry',
      dispenco: `Excel/CSV catalog import · PKR ${STARTER_PLAN.trialPricePkr} for ${STARTER_PLAN.trialDays} days, then PKR ${monthlyPkr}/mo`,
    },
  ],
  benefitsHeading: 'Why Pakistani Pharmacies Switch to Dispenco POS',
  benefits: [
    {
      title: 'Unit & Box Split Billing',
      description:
        'Sell full packs or loose strips/tablets on the same receipt with automatic pack-size price and stock conversion.',
    },
    {
      title: 'Fast Excel/CSV Migration',
      description:
        'Export your existing medical store product list to CSV, validate with Dispenco’s import template, and start billing the same day.',
    },
    {
      title: 'Counter Privacy Mode (Alt+V)',
      description:
        'Mask sensitive daily sales totals and profit figures with one keystroke whenever customers face your counter screen.',
    },
  ],
  faqs: [
    {
      question: 'Does Dispenco POS keep working if the internet goes down?',
      answer:
        'Yes. Once your medicine catalog is synced on the counter device, Dispenco queues sales locally in your browser during internet outages and syncs them automatically when your connection returns.',
    },
    {
      question: 'Which barcode scanners and receipt printers are supported?',
      answer:
        'Any standard USB or Bluetooth 1D/2D barcode scanner that types like a keyboard works automatically, alongside 58mm and 80mm thermal receipt printers and A4 PDF printing.',
    },
    {
      question: 'How does typo-tolerant medicine search help counter staff?',
      answer:
        'Even if a cashier misspells a brand or generic formula name, Dispenco surfaces matching medicines instantly along with available pack/unit stock and nearest-expiry batch.',
    },
    {
      question: 'How much does Dispenco cost and can I import my Excel stock list?',
      answer:
        `Dispenco starts with a ${STARTER_PLAN.trialDays}-day free trial (PKR ${STARTER_PLAN.trialPricePkr} first month, no credit card required) and costs PKR ${monthlyPkr}/month afterward on the Starter plan. You can import your Excel/CSV catalog using our downloadable template.`,
    },
  ],
  relatedLinks: [
    {
      title: 'Medicine Expiry Tracking Software',
      description: 'Automate FEFO batch selection and catch near-expiry stock in a 180-day warning queue.',
      href: '/medicine-expiry-tracking-software',
    },
    {
      title: 'Medical Store Khata Software',
      description: 'Replace paper udhaar notebooks with digital customer credit and supplier ledgers.',
      href: '/medical-store-khata-software',
    },
    {
      title: 'Multi-Store Pharmacy Software',
      description: 'Manage multiple branches, stock transfers, and mobile profit analytics in one place.',
      href: '/multi-store-pharmacy-software',
    },
    {
      title: 'Excel-to-POS Migration Guide',
      description: 'Clean medicine names, batch numbers, and expiry dates via CSV in under 15 minutes.',
      href: '/blog/migrate-pharmacy-inventory-excel-to-pos',
    },
  ],
  ctaTitle: 'Speed up your pharmacy counter today',
  ctaDescription:
    `Start your ${STARTER_PLAN.trialDays}-day free trial (PKR ${STARTER_PLAN.trialPricePkr}) with Excel/CSV catalog import, then PKR ${monthlyPkr}/month. Cancel anytime.`,
  schemaFeatures: [
    'F2 keyboard-driven POS checkout',
    'Typo-tolerant medicine and generic formula search',
    'Offline POS billing queue with automatic sync',
    'USB/Bluetooth barcode scanner and 58mm/80mm thermal receipt support',
    'Excel and CSV catalog import',
  ],
};

export default function PharmacyPosSoftwarePakistanPage() {
  return <CommercialLandingPage config={config} />;
}
