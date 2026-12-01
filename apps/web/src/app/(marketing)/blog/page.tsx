import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Calendar, Clock } from 'lucide-react';
import { STARTER_PLAN } from '@dispenco/types';
import { Badge } from '@/components/ui/badge';
import { blogPosts } from '@/components/marketing/blog-content';
import { marketingConfig } from '@/components/marketing/config';
import { PublicPage } from '@/components/marketing/public-page';
import { SpotlightCard, SpotlightGrid } from '@/components/marketing/spotlight-card';

const pagePath = '/blog';
const title = 'Pharmacy Operations & POS Blog | Dispenco';
const description =
  'Practical guides for Pakistani pharmacy and medical store owners on POS billing, FEFO medicine expiry tracking, digital Khata ledgers, and Excel catalog migration.';

export const metadata: Metadata = {
  metadataBase: new URL(marketingConfig.url),
  title,
  description,
  keywords: [
    'pharmacy software blog Pakistan',
    'medical store management guides',
    'FEFO expiry tracking guide',
    'pharmacy Khata ledger Pakistan',
  ],
  alternates: { canonical: pagePath },
  openGraph: {
    type: 'website',
    locale: 'en_PK',
    url: pagePath,
    siteName: 'Dispenco',
    title,
    description,
  },
  twitter: { card: 'summary_large_image', title, description },
};

const formatPkr = (amount: number) => new Intl.NumberFormat('en-PK').format(amount);

export default function BlogIndexPage() {
  const blogSchema = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'Dispenco Pharmacy Operations Blog',
    description,
    url: `${marketingConfig.url}${pagePath}`,
    publisher: { '@id': `${marketingConfig.url}/#organization` },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: marketingConfig.url },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${marketingConfig.url}${pagePath}` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([blogSchema, breadcrumbSchema]).replace(/</g, '\\u003c'),
        }}
      />
      <PublicPage
        eyebrow="Pharmacy Playbooks"
        title="Practical Guides for Pakistani Pharmacies"
        description="Step-by-step comparisons and counter workflows covering POS speed, FEFO expiry control, digital Khata, and inventory migration."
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
              Blog
            </span>
          </nav>
        }
        compactHeader
      >
        <div className="space-y-14">
          <SpotlightGrid className="grid gap-6 md:grid-cols-2">
            {blogPosts.map((post) => (
              <SpotlightCard
                key={post.slug}
                className="flex flex-col rounded-2xl border border-border/80 bg-card p-6 sm:p-7"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <Badge
                    variant="secondary"
                    className="border border-primary/20 bg-primary/10 text-primary dark:text-chart-1"
                  >
                    {post.category}
                  </Badge>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="size-3.5" aria-hidden="true" />
                      <time dateTime={post.publishedAt}>{post.publishedLabel}</time>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {post.readingTime}
                    </span>
                  </div>
                </div>

                <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="transition-colors hover:text-primary"
                  >
                    {post.title}
                  </Link>
                </h2>

                <p className="mt-3 flex-1 text-sm leading-6 text-muted-foreground">
                  {post.description}
                </p>

                <div className="mt-6 pt-4 border-t border-border/60">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="marketing-text-link inline-flex items-center gap-1.5 text-sm font-medium text-primary"
                  >
                    Read guide
                    <ArrowRight className="marketing-arrow size-4" aria-hidden="true" />
                  </Link>
                </div>
              </SpotlightCard>
            ))}
          </SpotlightGrid>

          {/* Trial CTA Banner */}
          <section className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-primary px-6 py-9 text-primary-foreground sm:flex-row sm:px-10">
            <div className="space-y-1.5 text-center sm:text-left">
              <h2 className="text-xl font-semibold sm:text-2xl">
                Ready to run your pharmacy without the paperwork?
              </h2>
              <p className="text-sm text-primary-foreground/85">
                Start your {STARTER_PLAN.trialDays}-day free trial (PKR{' '}
                {STARTER_PLAN.trialPricePkr} first month, no card required), then PKR{' '}
                {formatPkr(STARTER_PLAN.monthlyPkr)}/month.
              </p>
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
                View Pricing
              </Link>
            </div>
          </section>
        </div>
      </PublicPage>
    </>
  );
}
