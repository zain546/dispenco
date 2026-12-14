import { STARTER_PLAN } from '@dispenco/types';

export interface BlogComparisonTable {
  caption: string;
  columns: [string, string, string];
  rows: Array<[string, string, string]>;
}

export interface BlogSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface BlogFaq {
  question: string;
  answer: string;
}

export interface BlogRelatedLink {
  label: string;
  href: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  targetQuery: string;
  keywords: string[];
  category: string;
  publishedAt: string;
  publishedLabel: string;
  readingTime: string;
  quickAnswer: string;
  sections: BlogSection[];
  comparison: BlogComparisonTable;
  faqs: BlogFaq[];
  relatedLinks: BlogRelatedLink[];
}

const trialDays = STARTER_PLAN.trialDays;
const monthlyPkr = new Intl.NumberFormat('en-PK').format(STARTER_PLAN.monthlyPkr);

export const blogPosts: BlogPost[] = [
  {
    slug: 'medicine-batch-number-tracking-pharmacy',
    title: 'Medicine Batch Number Tracking for Pharmacies',
    description:
      'Learn how pharmacy medicine batch number tracking supports FEFO dispensing, near-expiry reviews, supplier returns, and cleaner inventory records in Pakistan.',
    targetQuery: 'medicine batch number tracking',
    keywords: [
      'medicine batch number tracking',
      'pharmacy batch tracking software Pakistan',
      'medicine expiry tracking software',
      'FEFO batch tracking pharmacy',
      'medical store inventory batch management',
    ],
    category: 'Inventory & FEFO',
    publishedAt: '2026-12-14',
    publishedLabel: 'December 14, 2026',
    readingTime: '6 min read',
    quickAnswer:
      'Medicine batch number tracking records the batch, expiry date, purchase cost, and available quantity for each medicine delivery. For a pharmacy, this makes FEFO dispensing practical at the counter, surfaces near-expiry stock before it becomes dead inventory, and provides clearer records for supplier returns and stock reviews.',
    sections: [
      {
        heading: 'What Medicine Batch Number Tracking Means in a Pharmacy',
        paragraphs: [
          'A medicine name is not enough to control pharmacy stock. The same product can arrive in several batches, each with a different expiry date, purchase cost, and remaining quantity. Batch number tracking keeps those deliveries separate instead of treating them as one generic stock total.',
          'For counter staff, the useful outcome is simple: when a patient buys a medicine, the POS can identify the earliest valid batch to sell first. For owners, every adjustment, return, and expiry write-off has a batch-level record to review.',
        ],
        bullets: [
          'Record the supplier batch number when receiving each delivery.',
          'Store the expiry date, purchase cost, and quantity against that batch, while keeping rack location on the product.',
          'Keep expired or returned stock separate from sellable inventory.',
          'Review batch history before resolving a stock discrepancy or supplier claim.',
        ],
      },
      {
        heading: 'A Practical FEFO Workflow for the Counter and Stock Room',
        paragraphs: [
          'FEFO means First-Expired, First-Out. Unlike FIFO, it does not assume the oldest delivery expires first. A newer delivery can carry a shorter expiry date, so the selling order should be based on the expiry date of each active batch.',
          'Start with clean receiving. Staff should confirm the batch number and expiry date from the carton before adding stock. At billing, use the earliest valid batch, then review short-dated stock on a regular schedule instead of waiting for a physical count.',
        ],
        bullets: [
          'Use a 90-day review to identify slow-moving stock that may need a transfer or supplier discussion.',
          'Use a 45-day review to prepare return paperwork while distributor policies still allow action.',
          'Use an urgent 13-day review for stock that needs immediate counter attention or a documented write-off decision.',
        ],
      },
      {
        heading: 'How to Introduce Batch Tracking Without Slowing Down Billing',
        paragraphs: [
          'Do not try to repair every historic stock record in one day. Import or enter your fast-moving medicines first, then add remaining batches during routine receiving and shelf checks. A CSV catalog can bring product names, barcodes, quantities, batch numbers, expiry dates, and rack locations into one controlled starting point.',
          'At the counter, barcode or F2 search should remain the main workflow. Batch selection happens behind the sale rather than asking staff to compare cartons under pressure. That keeps evening clinic queues moving while protecting older valid stock from being forgotten.',
        ],
      },
    ],
    comparison: {
      caption: 'Manual medicine batch registers compared with FEFO batch tracking software',
      columns: ['Workflow', 'Paper Register / Flat Stock Total', 'FEFO Batch Tracking (Dispenco)'],
      rows: [
        [
          'Receiving a delivery',
          'One total quantity is added; batch and expiry are often noted separately',
          'Batch number, expiry, quantity, and cost stay linked per batch alongside product rack location',
        ],
        [
          'Selecting stock at sale',
          'Cashier chooses the nearest box on the shelf',
          'POS prioritizes the earliest valid expiry batch',
        ],
        [
          'Near-expiry review',
          'Found during shelf checks or after a return window closes',
          'Batch watchlists support 90-, 45-, and 13-day reviews',
        ],
        [
          'Supplier returns and write-offs',
          'Loose notes make quantity and cost reconciliation difficult',
          'Batch-level records support supplier returns and audited write-offs',
        ],
      ],
    },
    faqs: [
      {
        question: 'What information should a pharmacy record for each medicine batch?',
        answer:
          'Record the product, supplier batch number, expiry date, received quantity, remaining quantity, purchase cost, and rack location. Keeping these fields together makes it easier to sell the right stock first and reconcile a supplier return later.',
      },
      {
        question: 'Is FIFO enough for pharmacy medicine inventory?',
        answer:
          'FIFO can be useful when deliveries have predictable shelf lives, but it can miss a newly delivered carton with a shorter expiry date. FEFO uses the actual expiry date, so it is more suitable for batch-sensitive pharmacy stock.',
      },
      {
        question: 'How often should a medical store review near-expiry batches?',
        answer:
          'A practical rhythm is a broad 90-day review, a focused 45-day return review, and an urgent 13-day review. The exact action should reflect product demand and each distributor’s return policy.',
      },
      {
        question: 'Can I begin batch tracking from an Excel medicine list?',
        answer:
          'Yes. Prepare a CSV with medicine names, barcodes, quantities, batch numbers, expiry dates, and rack locations, then validate the rows before import. Start with active fast-moving stock if your existing file needs cleanup.',
      },
    ],
    relatedLinks: [
      { label: 'Medicine Expiry Tracking Software', href: '/medicine-expiry-tracking-software' },
      { label: 'Pharmacy POS Software in Pakistan', href: '/pharmacy-pos-software-pakistan' },
      { label: 'Import Your Catalog Guide', href: '/support/import-your-catalog' },
    ],
  },
  {
    slug: 'best-pharmacy-software-in-pakistan',
    title: 'Best Pharmacy & Medical Store Software in Pakistan (2026 Comparison)',
    description:
      'Compare the best pharmacy software in Pakistan for 2026: cloud + offline POS, FEFO batch expiry tracking, digital Khata, and PKR 1,500/mo pricing.',
    targetQuery: 'best pharmacy software in Pakistan',
    keywords: [
      'best pharmacy software in Pakistan',
      'medical store software Pakistan',
      'pharmacy POS software Pakistan',
      'offline pharmacy POS',
      'Dispenco pricing PKR',
    ],
    category: 'Buying Guide',
    publishedAt: '2026-11-30',
    publishedLabel: 'November 30, 2026',
    readingTime: '6 min read',
    quickAnswer: `The best pharmacy software in Pakistan combines fast barcode and keyboard POS billing, offline sales queuing during internet drops, automated FEFO expiry tracking, and built-in digital Khata. Cloud-plus-offline platforms like Dispenco replace legacy single-PC tools for PKR ${monthlyPkr}/month after a ${trialDays}-day free trial, with Excel/CSV catalog import and Safepay PKR billing.`,
    sections: [
      {
        heading: 'What Pakistani Medical Stores Actually Need at the Counter',
        paragraphs: [
          'Most general retail POS tools fail inside a pharmacy because medicine billing is batch-sensitive, pack-and-strip split, and tightly tied to evening clinic rush hours. A cashier cannot afford slow exact-spelling searches when ten patients are waiting with prescriptions.',
          'When evaluating pharmacy software in Pakistan, look for four non-negotiables: F2-style keyboard speed with typo-tolerant search, automatic FEFO batch selection, offline resilience when PTCL or mobile hotspots drop, and clear PKR pricing without surprise dollar exchange swings.',
        ],
        bullets: [
          'Barcode + keyboard shortcuts (F2 search, F9 checkout) with 58mm/80mm thermal receipts.',
          'Offline POS queue that records bills locally and syncs once internet returns.',
          'FEFO expiry warning queue (default 180 days) for DRAP audit readiness and supplier returns.',
          'Built-in customer Khata and distributor balance tracking in one workspace.',
        ],
      },
      {
        heading: 'Cloud + Offline POS vs. Legacy Desktop Software',
        paragraphs: [
          'Traditional desktop medical store software installed on a single Windows PC locks the owner inside the shop. If the hard drive fails or Windows crashes, years of Khata and supplier records are at risk—and checking daily margins from home requires calling counter staff.',
          'Modern cloud-backed pharmacy platforms with local IndexedDB offline protection (such as Dispenco) solve both problems: your counter keeps billing offline during load-shedding or fiber outages, while owners monitor real-time sales, profit margins, and multi-branch transfers from any phone.',
        ],
      },
      {
        heading: 'Transparent PKR Pricing & Fast Onboarding',
        paragraphs: [
          `Instead of paying heavy upfront license fees or annual maintenance charges, Dispenco offers a ${trialDays}-day free trial (PKR 0 for the first month, no credit card required) followed by a flat PKR ${monthlyPkr}/month Starter plan paid locally via Safepay.`,
          'If you already maintain your medicine list in Excel or an older desktop tool, you can export a CSV and import products, batches, and rack locations directly.',
        ],
      },
    ],
    comparison: {
      caption: '2026 comparison of pharmacy management approaches in Pakistan',
      columns: ['Criteria', 'Legacy Desktop / Excel', 'Dispenco (Cloud + Offline POS)'],
      rows: [
        [
          'Counter Speed',
          'Mouse-heavy menus; exact spelling required',
          'F2 keyboard shortcuts + typo-tolerant medicine & generic search',
        ],
        [
          'Internet Outage Handling',
          'Cloud-only tools stop; local PCs risk drive loss',
          'Offline POS queues bills locally and syncs automatically online',
        ],
        [
          'Expiry & DRAP Traceability',
          'Manual shelf checks or non-batch stock counts',
          'Automated FEFO batch selection + 180-day expiry warning queue',
        ],
        [
          'Customer Khata & Suppliers',
          'Separate paper notebooks and loose invoices',
          'Integrated digital Khata, partial payments, and supplier balances',
        ],
        [
          'Pricing (PKR)',
          'High upfront setup + paid support visits',
          `PKR 0 for ${trialDays} days, then PKR ${monthlyPkr}/month via Safepay`,
        ],
      ],
    },
    faqs: [
      {
        question: 'Which pharmacy software works offline in Pakistan?',
        answer:
          'Dispenco includes offline POS resilience using local browser storage (IndexedDB). Once your catalog is synced, counters can keep billing if the internet disconnects and sync automatically when back online.',
      },
      {
        question: 'Can I check my pharmacy sales and profit from my mobile phone?',
        answer:
          'Yes. Dispenco is browser-based and responsive, allowing owners to monitor live daily revenue, batch-calculated profit margins, and multi-branch performance from any smartphone.',
      },
      {
        question: 'How much does Dispenco cost per month?',
        answer: `Dispenco starts with a ${trialDays}-day free trial (PKR 0, no card required) and continues at PKR ${monthlyPkr}/month on the Starter plan, payable in PKR via Safepay.`,
      },
    ],
    relatedLinks: [
      { label: 'Pharmacy POS Software in Pakistan', href: '/pharmacy-pos-software-pakistan' },
      { label: 'Medicine Expiry Tracking Software', href: '/medicine-expiry-tracking-software' },
      { label: 'Multi-Store Pharmacy Software', href: '/multi-store-pharmacy-software' },
    ],
  },
  {
    slug: 'reduce-medicine-expiry-loss-fefo',
    title: 'How to Reduce Medicine Expiry Loss in Your Pharmacy Using FEFO Tracking',
    description:
      'Learn how to reduce medicine expiry loss in your pharmacy using FEFO batch tracking, the 180-day expiry warning queue, and supplier return workflows.',
    targetQuery: 'how to reduce medicine expiry loss in pharmacy',
    keywords: [
      'how to reduce medicine expiry loss in pharmacy',
      'FEFO batch tracking',
      'medicine expiry tracking software',
      'pharmacy dead stock Pakistan',
      'DRAP batch traceability',
    ],
    category: 'Inventory & FEFO',
    publishedAt: '2026-11-30',
    publishedLabel: 'November 30, 2026',
    readingTime: '5 min read',
    quickAnswer:
      'To reduce medicine expiry loss, pharmacies should switch from manual FIFO shelf checks to automated FEFO (First-Expired, First-Out) batch tracking. FEFO automatically sells the earliest-expiring valid batch first at the POS counter, surfaces upcoming expiries in a 180-day warning queue, and supports timely supplier returns before distributor deadlines close.',
    sections: [
      {
        heading: 'Why FIFO Fails in Retail Pharmacies (and Why FEFO Wins)',
        paragraphs: [
          'Many stores try to follow FIFO (First-In, First-Out), assuming the oldest delivery expires first. In Pakistani pharmaceutical distribution, however, a newly delivered carton from a wholesaler often carries a shorter expiry date than stock already sitting on your shelf.',
          'FEFO (First-Expired, First-Out) solves this by sorting every unit strictly by its batch expiry date. When a cashier scans or picks a medicine in Dispenco, the POS automatically allocates the nearest-expiry sellable batch first.',
        ],
      },
      {
        heading: 'Running a Structured Near-Expiry Review',
        paragraphs: [
          'Catching an expired strip on the day of expiry is too late—distributors refuse returns once the expiry window passes. Dispenco flags upcoming expiries in one FEFO Expiry Warning Queue (defaulting to a 180-day window) so you can act early:',
        ],
        bullets: [
          'Early Queue Triage: Review slow-moving syrups and antibiotics inside the 180-day queue to arrange distributor replacement or inter-branch transfers.',
          'Supplier Return Claims: Submit formal supplier return claims before distributor cut-off windows and reconcile credit against supplier balances.',
          'Counter Prioritization: Keep short-dated OTC items visible while FEFO automatically depletes the earliest valid batch first.',
          'Audited Write-Offs: Log any remaining expired items cleanly for DRAP inspection readiness and accurate net profit reporting.',
        ],
      },
    ],
    comparison: {
      caption: 'FIFO vs. FEFO vs. manual shelf checks for pharmacy batch control',
      columns: ['Dimension', 'Manual / FIFO Guessing', 'Automated FEFO (Dispenco)'],
      rows: [
        [
          'Batch Selection at Sale',
          'Counter staff pick whichever box is in front',
          'POS automatically selects earliest-expiring active batch',
        ],
        [
          'Short-Expiry New Deliveries',
          'New short-expiry stock sits behind older long-expiry stock',
          'Ranked strictly by expiry date regardless of purchase date',
        ],
        [
          'Return Window Recovery',
          'Discovered after distributor return deadline passes',
          '180-day expiry warning queue flags batches early for supplier returns',
        ],
        [
          'DRAP & Profit Accuracy',
          'Unrecorded dead stock inflates paper inventory value',
          'Audited expiry write-offs + exact batch-level margin calculation',
        ],
      ],
    },
    faqs: [
      {
        question: 'What is the difference between FIFO and FEFO in a pharmacy?',
        answer:
          'FIFO sells stock in the order it was purchased, while FEFO (First-Expired, First-Out) sells stock in order of earliest expiry date—preventing short-expiry deliveries from getting trapped on shelves.',
      },
      {
        question: 'Does Dispenco prevent cashiers from selling expired batches?',
        answer:
          'Yes. Dispenco separates expired stock from sellable inventory and tracks batch expiry dates at checkout so expired medicines are flagged and excluded from active FEFO allocation.',
      },
      {
        question: 'Can I transfer near-expiry medicines to another branch?',
        answer:
          'Yes. Using Dispenco’s inter-store stock transfers, you can move slow-moving batches from one outlet to a busier branch while preserving full batch and expiry history.',
      },
    ],
    relatedLinks: [
      { label: 'Medicine Expiry Tracking Software', href: '/medicine-expiry-tracking-software' },
      { label: 'Multi-Store Pharmacy Software', href: '/multi-store-pharmacy-software' },
      { label: 'Pharmacy POS Software in Pakistan', href: '/pharmacy-pos-software-pakistan' },
    ],
  },
  {
    slug: 'replace-paper-khata-digital-pharmacy-ledger',
    title:
      'How Pakistani Medical Stores Replace Paper Khata Notebooks Without Losing Customer Trust',
    description:
      'Learn how Pakistani medical stores manage digital Khata ledgers with credit limits, partial payments, supplier balances, and Safepay billing.',
    targetQuery: 'medical store khata management',
    keywords: [
      'medical store khata management',
      'pharmacy khata software Pakistan',
      'digital udhaar ledger medical store',
      'pharmacy supplier balance tracking',
      'Safepay pharmacy billing',
    ],
    category: 'Khata & Billing',
    publishedAt: '2026-11-30',
    publishedLabel: 'November 30, 2026',
    readingTime: '5 min read',
    quickAnswer:
      'Pakistani medical stores replace paper Khata notebooks smoothly by linking customer phone numbers to a POS-connected digital ledger. Every credit sale, partial repayment, and supplier purchase invoice updates automatically with itemized receipt history—eliminating calculation disputes while keeping counter staff accountable. Dispenco includes digital Khata from PKR 1,500/month after a 30-day free trial.',
    sections: [
      {
        heading: 'Why Paper Udhaar Registers Break Down as Your Store Grows',
        paragraphs: [
          'Neighborhood medical stores in Pakistan rely heavily on trusted monthly credit accounts for chronic patients, local clinics, and regular families. On paper, however, rush-hour credit sales are frequently written on scrap slips and forgotten before entering the main register.',
          'Even worse, crossed-out partial repayments create awkward disputes when a patient asks for their itemized medicine history at the end of the month.',
        ],
      },
      {
        heading: '4 Steps to Transition Customers to a Digital Khata',
        paragraphs: [
          'Moving off paper does not require disrupting loyal customers. Follow a clean rollout over one billing cycle:',
        ],
        bullets: [
          'Link by Phone Number: Create customer profiles with name, phone number, and an optional credit limit.',
          'Post Credit Directly at Checkout: Select Credit / Khata as the payment mode at the POS so every medicine and quantity is tied to an exact receipt.',
          'Record Partial Payments Cleanly: When a customer pays PKR 2,000 toward a PKR 6,850 balance, log the partial payment with date and payment method so both balances update immediately.',
          'Track Distributor Balances Together: Log supplier purchase invoices and returns in the same system, and settle your own Dispenco subscription in PKR via Safepay.',
        ],
      },
    ],
    comparison: {
      caption: 'Paper Khata notebook vs. standalone ledger app vs. Dispenco Digital Khata',
      columns: ['Feature', 'Paper Notebook / Generic App', 'Dispenco Digital Khata'],
      rows: [
        [
          'POS Integration',
          'Manual double-entry after billing',
          'Credit sales post automatically from POS checkout',
        ],
        [
          'Itemized Receipt Proof',
          'Only total amount written; no medicine list',
          'Every Khata entry links to exact medicines, quantities, and dates',
        ],
        [
          'Partial Repayments',
          'Crossed-out figures prone to arithmetic error',
          'Date-stamped partial payment logs with live running balance',
        ],
        [
          'Supplier & Staff Control',
          'No supplier ledger linkage; anyone can alter pages',
          'Purchase invoices + supplier balances + tamper-proof audit trail',
        ],
      ],
    },
    faqs: [
      {
        question: 'Can customers make partial payments on their Khata account?',
        answer:
          'Yes. Dispenco records partial or full repayments in cash or digital payment methods, automatically updating the customer’s remaining balance and preserving full payment history.',
      },
      {
        question: 'Can I set credit limits so staff do not over-extend udhaar?',
        answer:
          'Yes. You can define credit limits per customer and keep an auditable log of every credit transaction and repayment—staff cannot silently delete past entries.',
      },
      {
        question: 'How does Safepay fit into Dispenco billing?',
        answer: `Your Dispenco store subscription is billed transparently in PKR via Safepay digital payments after your ${trialDays}-day free trial (PKR 0 first month, PKR ${monthlyPkr}/month afterward).`,
      },
    ],
    relatedLinks: [
      { label: 'Medical Store Khata Software', href: '/medical-store-khata-software' },
      { label: 'Pharmacy POS Software in Pakistan', href: '/pharmacy-pos-software-pakistan' },
      { label: 'Medicine Expiry Tracking Software', href: '/medicine-expiry-tracking-software' },
    ],
  },
  {
    slug: 'migrate-pharmacy-inventory-excel-to-pos',
    title: 'How to Move Your Pharmacy Stock from Excel to a POS System in Under 15 Minutes',
    description:
      'Step-by-step guide to import pharmacy stock from Excel to a POS in 15 minutes—clean medicine names, batch numbers, and expiry dates via CSV.',
    targetQuery: 'import pharmacy stock from excel to pos',
    keywords: [
      'import pharmacy stock from excel to pos',
      'pharmacy inventory excel csv import',
      'migrate medical store stock to POS',
      'Dispenco CSV import template',
      'pharmacy software onboarding Pakistan',
    ],
    category: 'Onboarding Guide',
    publishedAt: '2026-11-30',
    publishedLabel: 'November 30, 2026',
    readingTime: '4 min read',
    quickAnswer:
      'You can move your pharmacy stock from Excel to a POS in under 15 minutes by downloading Dispenco’s CSV import template, mapping your medicine names, retail/purchase prices, batch numbers, and YYYY-MM-DD expiry dates, validating rows in the preview screen, and confirming import. Start free for 30 days (PKR 0), then PKR 1,500/month.',
    sections: [
      {
        heading: 'Why Owners Delay Switching (and Why CSV Import Fixes It)',
        paragraphs: [
          'The biggest fear when switching pharmacy software is spending three weeks re-typing 2,000+ medicines by hand. If your current desktop POS exports to Excel/CSV—or you already keep your stock sheet in Excel—you can migrate in one sitting.',
          'Start with your active fast-moving products first or bring in your full sheet using a structured CSV template.',
        ],
      },
      {
        heading: '15-Minute Excel-to-POS Migration Checklist',
        paragraphs: [
          'Follow these four quick steps inside Dispenco’s inventory importer:',
        ],
        bullets: [
          'Step 1 — Download the CSV Template (2 mins): Open Inventory Import and click "Download CSV Template" so your column headers match cleanly.',
          'Step 2 — Clean Key Columns in Excel (6 mins): Verify product name, generic formula, unit/pack type, selling price, purchase cost, barcode, batch number, rack location, and expiry date formatted as YYYY-MM-DD.',
          'Step 3 — Upload & Validate Rows (4 mins): Upload your CSV (saved as UTF-8 CSV from Excel) and review Dispenco’s row-level validation highlights before committing.',
          'Step 4 — Run a 1-Minute Test Sale (3 mins): Open POS (press F2), scan or search 2–3 imported medicines, verify FEFO batch selection and prices, and you are ready for live counter billing.',
        ],
      },
    ],
    comparison: {
      caption: 'Manual product re-entry vs. Dispenco Excel/CSV catalog import',
      columns: ['Migration Task', 'Manual Typing One by One', 'Dispenco CSV/Excel Import'],
      rows: [
        [
          'Time for 1,000+ Medicines',
          'Several days to weeks of counter downtime',
          'Under 15 minutes using the CSV template',
        ],
        [
          'Batch & Expiry Setup',
          'Often skipped during rushed manual entry',
          'Batch numbers, expiry dates, and rack locations imported together',
        ],
        [
          'Error Checking',
          'Typos discovered weeks later during billing',
          'Pre-import validation flags missing or malformed rows immediately',
        ],
        [
          'Cost to Test',
          'Paid onboarding or locked contracts',
          `Free during ${trialDays}-day trial (PKR 0), then PKR ${monthlyPkr}/month`,
        ],
      ],
    },
    faqs: [
      {
        question: 'What file format does Dispenco accept for catalog import?',
        answer:
          'Dispenco accepts standard CSV files. If your stock list is in an Excel (.xlsx) workbook, simply choose "Save As → CSV (Comma delimited)" and upload it into the import screen.',
      },
      {
        question: 'Can I import batch numbers, expiry dates, and rack locations too?',
        answer:
          'Yes. The Dispenco import template supports medicine names, generic formulas, barcodes, selling and purchase prices, stock quantities, batch numbers, expiry dates, and shelf rack locations.',
      },
      {
        question: 'What if I have duplicate rows or formatting mistakes in my Excel sheet?',
        answer:
          'Dispenco validates every row before importing and flags invalid fields so you can fix them safely before adding stock to your live POS.',
      },
    ],
    relatedLinks: [
      { label: 'Pharmacy POS Software in Pakistan', href: '/pharmacy-pos-software-pakistan' },
      { label: 'Medicine Expiry Tracking Software', href: '/medicine-expiry-tracking-software' },
      { label: 'Import Catalog Support Guide', href: '/support/import-your-catalog' },
    ],
  },
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return blogPosts.find((post) => post.slug === slug);
}
