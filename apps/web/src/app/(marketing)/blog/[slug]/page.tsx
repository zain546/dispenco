import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Calendar, CheckCircle2, Clock } from 'lucide-react';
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
import { blogPosts, getBlogPost } from '@/components/marketing/blog-content';
import { marketingConfig } from '@/components/marketing/config';
import { PublicPage } from '@/components/marketing/public-page';

export const dynamicParams = false;

export function generateStaticParams() {
  return blogPosts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  const pagePath = `/blog/${post.slug}`;
  const fullTitle = `${post.title} | Dispenco`;

  return {
    metadataBase: new URL(marketingConfig.url),
    title: fullTitle,
    description: post.description,
    keywords: post.keywords,
    alternates: { canonical: pagePath },
    openGraph: {
      type: 'article',
      locale: 'en_PK',
      url: pagePath,
      siteName: 'Dispenco',
      title: fullTitle,
      description: post.description,
      publishedTime: post.publishedAt,
      authors: ['Dispenco Team'],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description: post.description,
    },
  };
}

const formatPkr = (amount: number) => new Intl.NumberFormat('en-PK').format(amount);

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  const canonicalUrl = `${marketingConfig.url}/blog/${post.slug}`;

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt,
    dateModified: post.publishedAt,
    inLanguage: 'en-PK',
    image: `${marketingConfig.url}/opengraph-image.png`,
    author: {
      '@type': 'Organization',
      name: 'Dispenco',
      url: marketingConfig.url,
    },
    publisher: { '@id': `${marketingConfig.url}/#organization` },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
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
        name: 'Blog',
        item: `${marketingConfig.url}/blog`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: post.title,
        item: canonicalUrl,
      },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: post.faqs.map(({ question, answer }) => ({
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
          __html: JSON.stringify([articleSchema, breadcrumbSchema, faqSchema]).replace(
            /</g,
            '\\u003c',
          ),
        }}
      />
      <PublicPage
        eyebrow={post.category}
        title={post.title}
        description={post.description}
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
            <Link
              href="/blog"
              className="marketing-text-link rounded-sm py-0.5 hover:text-foreground"
            >
              Blog
            </Link>
            <span aria-hidden="true" className="text-muted-foreground/50">
              /
            </span>
            <span aria-current="page" className="font-medium text-foreground">
              {post.title}
            </span>
          </nav>
        }
        compactHeader
        narrow
      >
        <div className="space-y-12">
          {/* Article Meta Bar */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground border-b border-border/70 pb-5">
            <Badge
              variant="secondary"
              className="border border-primary/20 bg-primary/10 text-primary dark:text-chart-1"
            >
              {post.category}
            </Badge>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="size-3.5" aria-hidden="true" />
              <time dateTime={post.publishedAt}>{post.publishedLabel}</time>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" aria-hidden="true" />
              {post.readingTime}
            </span>
          </div>

          {/* 40-60 Word GEO Direct-Answer Summary */}
          <aside
            aria-label="Quick answer"
            className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-4 sm:px-6 sm:py-5"
          >
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary dark:text-chart-1">
              Quick Answer
            </p>
            <p className="text-sm leading-6 text-foreground">{post.quickAnswer}</p>
          </aside>

          {/* Main Article Body */}
          <article className="space-y-10">
            {post.sections.map((section) => (
              <section key={section.heading} className="space-y-4">
                <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  {section.heading}
                </h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-7 text-muted-foreground sm:text-base">
                    {paragraph}
                  </p>
                ))}
                {section.bullets && (
                  <ul className="space-y-2.5 pt-1">
                    {section.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2.5 text-sm leading-6 text-foreground"
                      >
                        <CheckCircle2
                          className="mt-1 size-4 shrink-0 text-success"
                          aria-hidden="true"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            {/* Structured Comparison Table */}
            <section className="space-y-4">
              <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                Side-by-Side Comparison
              </h2>
              <div className="overflow-hidden rounded-2xl border border-border/80 bg-card">
                <Table>
                  <caption className="sr-only">{post.comparison.caption}</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col" className="px-4 py-3 text-xs font-semibold">
                        {post.comparison.columns[0]}
                      </TableHead>
                      <TableHead scope="col" className="px-4 py-3 text-xs font-semibold">
                        {post.comparison.columns[1]}
                      </TableHead>
                      <TableHead
                        scope="col"
                        className="px-4 py-3 text-xs font-semibold text-primary"
                      >
                        {post.comparison.columns[2]}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {post.comparison.rows.map(([label, legacy, dispenco]) => (
                      <TableRow key={label}>
                        <td className="px-4 py-3.5 text-xs font-medium text-foreground sm:text-sm">
                          {label}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground sm:text-sm">
                          {legacy}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-foreground sm:text-sm">
                          {dispenco}
                        </td>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
          </article>

          {/* Article FAQ */}
          <section aria-labelledby="article-faq-heading" className="space-y-5">
            <h2
              id="article-faq-heading"
              className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
            >
              Frequently Asked Questions
            </h2>
            <Accordion
              type="single"
              collapsible
              className="rounded-2xl border border-border/80 bg-card px-6"
            >
              {post.faqs.map((faq, index) => (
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

          {/* Related Solution Links */}
          <section aria-labelledby="related-solutions-heading" className="space-y-4">
            <h2
              id="related-solutions-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Explore Related Dispenco Solutions
            </h2>
            <div className="flex flex-wrap gap-3">
              {post.relatedLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-card px-4 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary sm:text-sm"
                >
                  {link.label}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>

          {/* Bottom 30-Day Free Trial CTA Card */}
          <section className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-primary px-6 py-8 text-primary-foreground sm:flex-row sm:px-8">
            <div className="space-y-1.5 text-center sm:text-left">
              <h2 className="text-lg font-semibold sm:text-xl">
                Try Dispenco free for {STARTER_PLAN.trialDays} days
              </h2>
              <p className="text-sm text-primary-foreground/85">
                PKR {STARTER_PLAN.trialPricePkr} for your first month (no credit card required),
                then PKR {formatPkr(STARTER_PLAN.monthlyPkr)}/month with Excel/CSV import.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
              <Link
                href={marketingConfig.trialHref}
                className="inline-flex items-center gap-2 rounded-xl bg-background px-5 py-2.5 text-sm font-semibold text-foreground shadow-xs transition hover:bg-background/90"
              >
                Start Free Trial
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/#pricing"
                className="inline-flex items-center rounded-xl border border-primary-foreground/30 px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary-foreground/10"
              >
                Pricing
              </Link>
            </div>
          </section>
        </div>
      </PublicPage>
    </>
  );
}
