import type { Metadata } from 'next';
import { STARTER_PLAN } from '@dispenco/types';
import { marketingConfig } from '@/components/marketing/config';
import { Hero } from '@/components/marketing/hero';
import { TrustStrip } from '@/components/marketing/trust-strip';
import { Features } from '@/components/marketing/features';
import { HowItWorks } from '@/components/marketing/how-it-works';
import { Pricing } from '@/components/marketing/pricing';
import { Faq, faqQuestions } from '@/components/marketing/faq';
import { FinalCta } from '@/components/marketing/final-cta';

const title = 'Dispenco — Pharmacy Inventory & POS Billing Software in Pakistan';
const description =
  'Run your pharmacy, not your paperwork. Barcode & offline POS billing, FEFO expiry tracking, and Khata ledger for pharmacies in Pakistan. 30-day free trial.';

export const metadata: Metadata = {
  metadataBase: new URL(marketingConfig.url),
  title,
  description,
  keywords: [
    'pharmacy software in Pakistan',
    'medical store POS billing software',
    'medicine expiry tracking software',
    'FEFO batch tracking pharmacy',
    'pharmacy Khata ledger software',
    'offline pharmacy POS Pakistan',
    'Dispenco',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'en_PK',
    url: '/',
    siteName: 'Dispenco',
    title,
    description,
  },
  twitter: { card: 'summary_large_image', title, description },
};

// Organization + WebSite tell Google which logo and site name to show in Search.
const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${marketingConfig.url}/#organization`,
  name: 'Dispenco',
  url: marketingConfig.url,
  logo: {
    '@type': 'ImageObject',
    url: `${marketingConfig.url}/brand/dispenco-logo.png`,
    width: 512,
    height: 512,
  },
  image: `${marketingConfig.url}/brand/dispenco-logo.png`,
  email: marketingConfig.email,
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer support',
    telephone: marketingConfig.whatsappNumber,
    email: marketingConfig.email,
    areaServed: 'PK',
    availableLanguage: ['en', 'ur'],
  },
};

const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${marketingConfig.url}/#website`,
  name: 'Dispenco',
  url: marketingConfig.url,
  publisher: { '@id': `${marketingConfig.url}/#organization` },
};

const softwareSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Dispenco',
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'Pharmacy Inventory & POS Billing Software',
  operatingSystem: 'Web, Windows, Android, iOS',
  url: marketingConfig.url,
  image: `${marketingConfig.url}/brand/dispenco-logo.png`,
  publisher: { '@id': `${marketingConfig.url}/#organization` },
  description,
  inLanguage: 'en-PK',
  offers: [
    {
      '@type': 'Offer',
      name: `${STARTER_PLAN.trialDays}-Day Free Trial`,
      price: String(STARTER_PLAN.trialPricePkr),
      priceCurrency: STARTER_PLAN.currency,
      availability: 'https://schema.org/InStock',
      url: `${marketingConfig.url}${marketingConfig.trialHref}`,
      eligibleDuration: {
        '@type': 'QuantitativeValue',
        value: STARTER_PLAN.trialDays,
        unitCode: 'DAY',
      },
      seller: { '@id': `${marketingConfig.url}/#organization` },
    },
    {
      '@type': 'Offer',
      name: `${STARTER_PLAN.name} Plan (Monthly)`,
      price: String(STARTER_PLAN.monthlyPkr),
      priceCurrency: STARTER_PLAN.currency,
      priceValidUntil: '2027-12-31',
      availability: 'https://schema.org/InStock',
      url: `${marketingConfig.url}/#pricing`,
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: String(STARTER_PLAN.monthlyPkr),
        priceCurrency: STARTER_PLAN.currency,
        billingDuration: 1,
        unitCode: 'MON',
      },
      seller: { '@id': `${marketingConfig.url}/#organization` },
    },
  ],
  featureList: [
    'FEFO batch and expiry date tracking',
    'Fast barcode and keyboard POS billing with thermal receipts',
    'Offline POS billing resilience with automatic sync',
    'Digital Khata and customer credit ledger',
    'Stock purchase orders and supplier balances',
    'Multi-branch chain management and inter-store stock transfers',
    'Excel and CSV catalog import',
    'Daily sales and gross profit analytics',
    'Safepay digital subscription payments in PKR',
  ],
};

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqQuestions.map(({ question, answer }) => ({
    '@type': 'Question',
    name: question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: answer,
    },
  })),
};

export default function MarketingPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            organizationSchema,
            websiteSchema,
            softwareSchema,
            faqSchema,
          ]).replace(/</g, '\\u003c'),
        }}
      />
      <Hero />
      <TrustStrip />
      <Features />
      <HowItWorks />
      <Pricing />
      <Faq />
      <FinalCta />
    </>
  );
}
