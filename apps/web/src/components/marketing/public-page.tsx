import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import { cn } from '@/lib/utils';
import { marketingConfig } from './config';

export interface BreadcrumbItem {
  name: string;
  href?: string;
}

export function publicPageMetadata(title: string, description: string, path: string): Metadata {
  const fullTitle = `${title} | Dispenco`;
  return {
    metadataBase: new URL(marketingConfig.url),
    title: fullTitle,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: 'Dispenco',
      locale: 'en_PK',
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description },
  };
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.href ? { item: item.href.startsWith('http') ? item.href : `${marketingConfig.url}${item.href}` } : {}),
    })),
  };
}

export function buildSoftwareApplicationSchema({
  path,
  description,
  featureList,
}: {
  path: string;
  description: string;
  featureList: string[];
}) {
  const canonicalUrl = `${marketingConfig.url}${path}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Dispenco',
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Pharmacy Inventory & POS Billing Software',
    operatingSystem: 'Web, Windows, Android, iOS',
    url: canonicalUrl,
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
    featureList,
  };
}

export function MarketingBreadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground md:mb-8"
    >
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <span key={item.name} className="inline-flex items-center gap-1.5">
            {index > 0 && (
              <span aria-hidden="true" className="text-muted-foreground/50">
                /
              </span>
            )}
            {!isLast && item.href ? (
              <Link href={item.href} className="marketing-text-link rounded-sm py-0.5 hover:text-foreground">
                {item.name}
              </Link>
            ) : (
              <span aria-current={isLast ? 'page' : undefined} className="font-medium text-foreground">
                {item.name}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function PublicPage({
  eyebrow,
  title,
  description,
  actions,
  aside,
  breadcrumb,
  children,
  backHref = '/',
  backLabel = 'Back to home',
  narrow = false,
  compactHeader = false,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
  aside?: ReactNode;
  breadcrumb?: ReactNode;
  children: ReactNode;
  backHref?: string;
  backLabel?: string;
  narrow?: boolean;
  compactHeader?: boolean;
}) {
  return (
    <section
      aria-labelledby="public-page-title"
      className={cn(
        'px-5 sm:px-8',
        compactHeader ? 'pt-7 pb-16 md:pt-10 md:pb-24' : 'pt-10 pb-20 md:pt-14 md:pb-28',
      )}
    >
      <div className={narrow ? 'mx-auto max-w-3xl' : 'mx-auto max-w-6xl'}>
        {breadcrumb ?? (
          <Link
            href={backHref}
            className={cn(
              'marketing-text-link inline-flex items-center gap-2 rounded-md py-1 text-xs text-muted-foreground hover:text-foreground',
              compactHeader ? 'mb-6 md:mb-8' : 'mb-12',
            )}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {backLabel}
          </Link>
        )}
        <header
          className={cn(
            aside ? 'grid items-center gap-8 lg:grid-cols-12 lg:gap-10' : 'max-w-2xl',
            compactHeader ? 'mb-8 md:mb-9' : 'mb-12',
          )}
        >
          <div className={aside ? 'lg:col-span-7' : undefined}>
            <p className="marketing-eyebrow mb-3 text-overline text-primary dark:text-primary-foreground">
              {eyebrow}
            </p>
            <h1
              id="public-page-title"
              className="text-4xl leading-tight font-semibold tracking-tight text-balance md:text-5xl"
            >
              {title}
            </h1>
            <p className="mt-4 text-base leading-7 text-pretty text-muted-foreground md:text-lg">
              {description}
            </p>
            {actions && <div className="mt-6">{actions}</div>}
          </div>
          {aside && <div className="lg:col-span-5">{aside}</div>}
        </header>
        {children}
      </div>
    </section>
  );
}
