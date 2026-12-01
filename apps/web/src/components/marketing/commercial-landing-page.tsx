import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { marketingConfig } from './config';
import { LandingHeroPreview, type LandingPreviewKind } from './landing-previews';
import { PublicPage } from './public-page';
import { CtaButtons } from './shared';
import { SpotlightCard, SpotlightGrid } from './spotlight-card';

export interface LandingFeatureItem {
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface LandingComparisonRow {
  criterion: string;
  legacy: string;
  dispenco: string;
}

export interface LandingFaqItem {
  question: string;
  answer: string;
}

export interface LandingRelatedLink {
  title: string;
  description: string;
  href: string;
}

export interface CommercialLandingConfig {
  path: string;
  preview: LandingPreviewKind;
  eyebrow: string;
  title: string;
  description: string;
  quickAnswer: string;
  highlightsHeading: string;
  highlights: LandingFeatureItem[];
  comparisonHeading: string;
  comparisonSubtitle: string;
  legacyColumnLabel: string;
  comparisonRows: LandingComparisonRow[];
  benefitsHeading: string;
  benefits: Array<{ title: string; description: string }>;
  faqs: LandingFaqItem[];
  relatedLinks: LandingRelatedLink[];
  ctaTitle: string;
  ctaDescription: string;
  schemaFeatures: string[];
}

const formatPkr = (amount: number) => new Intl.NumberFormat('en-PK').format(amount);

export function CommercialLandingPage({ config }: { config: CommercialLandingConfig }) {
  const canonicalUrl = `${marketingConfig.url}${config.path}`;

  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Dispenco',
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Pharmacy Inventory & POS Billing Software',
    operatingSystem: 'Web, Windows, Android, iOS',
    url: canonicalUrl,
    image: `${marketingConfig.url}/brand/dispenco-logo.png`,
    publisher: { '@id': `${marketingConfig.url}/#organization` },
    description: config.description,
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
    featureList: config.schemaFeatures,
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: marketingConfig.url,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: config.eyebrow,
        item: canonicalUrl,
      },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: config.faqs.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([softwareSchema, breadcrumbSchema, faqSchema]).replace(
            /</g,
            '\\u003c',
          ),
        }}
      />
      <PublicPage
        eyebrow={config.eyebrow}
        title={config.title}
        description={config.description}
        actions={<CtaButtons />}
        aside={<LandingHeroPreview kind={config.preview} />}
        breadcrumb={
          <nav
            aria-label="Breadcrumb"
            className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground md:mb-8"
          >
            <Link href="/" className="marketing-text-link rounded-sm py-0.5 hover:text-foreground">
              Home
            </Link>
            <span aria-hidden="true" className="text-muted-foreground/50">
              /
            </span>
            <span aria-current="page" className="font-medium text-foreground">
              {config.eyebrow}
            </span>
          </nav>
        }
        compactHeader
      >
        <div className="space-y-14">
          {/* Quick-Answer Summary Block (GEO) */}
          <aside
            aria-label="Overview summary"
            className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-4 sm:px-6 sm:py-4.5"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="border border-primary/20 bg-primary/10 text-primary dark:text-chart-1"
              >
                {STARTER_PLAN.trialDays}-day free trial · PKR {formatPkr(STARTER_PLAN.monthlyPkr)}/mo
              </Badge>
            </div>
            <p className="text-sm leading-6 text-foreground">{config.quickAnswer}</p>
          </aside>

          {/* Core Capabilities Grid */}
          <section aria-labelledby="capabilities-heading" className="space-y-6">
            <h2
              id="capabilities-heading"
              className="text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {config.highlightsHeading}
            </h2>
            <SpotlightGrid className="grid gap-6 md:grid-cols-2">
              {config.highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <SpotlightCard
                    key={item.title}
                    className="rounded-2xl border border-border/80 bg-card p-6 sm:p-8"
                  >
                    <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <h3 className="mb-2 text-lg font-semibold tracking-tight">{item.title}</h3>
                    <p className="text-sm leading-6 text-muted-foreground">{item.description}</p>
                  </SpotlightCard>
                );
              })}
            </SpotlightGrid>
          </section>

          {/* Comparison Table */}
          <section aria-labelledby="comparison-heading" className="space-y-6">
            <div className="space-y-2">
              <h2
                id="comparison-heading"
                className="text-2xl font-semibold tracking-tight sm:text-3xl"
              >
                {config.comparisonHeading}
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                {config.comparisonSubtitle}
              </p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-border/80 bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" className="px-4 py-3 text-xs font-semibold">
                      Workflow
                    </TableHead>
                    <TableHead scope="col" className="px-4 py-3 text-xs font-semibold">
                      {config.legacyColumnLabel}
                    </TableHead>
                    <TableHead scope="col" className="px-4 py-3 text-xs font-semibold text-primary">
                      Dispenco
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {config.comparisonRows.map((row) => (
                    <TableRow key={row.criterion}>
                      <td className="px-4 py-3.5 text-xs font-medium text-foreground sm:text-sm">
                        {row.criterion}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-muted-foreground sm:text-sm">
                        {row.legacy}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-foreground sm:text-sm">
                        {row.dispenco}
                      </td>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          {/* Operational Outcomes */}
          <section
            aria-labelledby="outcomes-heading"
            className="rounded-3xl border border-border/80 bg-muted/40 p-6 sm:p-10"
          >
            <h2
              id="outcomes-heading"
              className="mb-6 text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {config.benefitsHeading}
            </h2>
            <div className="grid gap-6 md:grid-cols-3">
              {config.benefits.map((benefit) => (
                <div key={benefit.title} className="space-y-2">
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <CheckCircle2
                      className="size-5 shrink-0 text-success"
                      aria-hidden="true"
                    />
                    <span>{benefit.title}</span>
                  </div>
                  <p className="text-sm leading-6 text-muted-foreground">{benefit.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Page-Specific FAQ */}
          <section aria-labelledby="faq-heading" className="space-y-6">
            <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Frequently Asked Questions
            </h2>
            <Accordion
              type="single"
              collapsible
              className="rounded-2xl border border-border/80 bg-card px-6"
            >
              {config.faqs.map((faq, index) => (
                <AccordionItem
                  key={faq.question}
                  value={`faq-${index}`}
                  className="border-b border-border/80 last:border-b-0"
                >
                  <AccordionTrigger className="py-5 text-left text-base font-medium hover:no-underline">
                    {faq.question}
                  </AccordionTrigger>
                  <AccordionContent className="pb-5 text-sm leading-7 text-muted-foreground">
                    {faq.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>

          {/* Related Pharmacy Solutions (Internal Linking) */}
          <section aria-labelledby="related-heading" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id="related-heading"
                className="text-xl font-semibold tracking-tight sm:text-2xl"
              >
                Explore More Dispenco Capabilities
              </h2>
              <Link
                href="/#pricing"
                className="marketing-text-link inline-flex items-center gap-1.5 text-sm font-medium text-primary"
              >
                View PKR {formatPkr(STARTER_PLAN.monthlyPkr)}/mo pricing
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {config.relatedLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group rounded-2xl border border-border/80 bg-card p-5 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground group-hover:text-primary">
                      {link.title}
                    </h3>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    {link.description}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {/* Conversion CTA Strip */}
          <section className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-primary px-6 py-9 text-primary-foreground sm:flex-row sm:px-10">
            <div className="space-y-1.5 text-center sm:text-left">
              <h2 className="text-xl font-semibold sm:text-2xl">{config.ctaTitle}</h2>
              <p className="text-sm text-primary-foreground/85">{config.ctaDescription}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
              <Link
                href={marketingConfig.trialHref}
                className="inline-flex items-center gap-2 rounded-xl bg-background px-5 py-3 text-sm font-semibold text-foreground shadow-xs transition hover:bg-background/90"
              >
                Start {STARTER_PLAN.trialDays}-Day Free Trial
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/#pricing"
                className="inline-flex items-center rounded-xl border border-primary-foreground/30 px-4 py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary-foreground/10"
              >
                PKR {formatPkr(STARTER_PLAN.monthlyPkr)}/mo Plan
              </Link>
            </div>
          </section>
        </div>
      </PublicPage>
    </>
  );
}
