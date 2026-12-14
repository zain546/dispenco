import Link from 'next/link';
import { ArrowUpRight, LifeBuoy } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import {
  buildBreadcrumbSchema,
  MarketingBreadcrumb,
  PublicPage,
  publicPageMetadata,
  serializeJsonLd,
} from '@/components/marketing/public-page';
import { SupportSearch } from '@/components/marketing/support-search';

export const metadata = publicPageMetadata(
  'Help & Support Guides',
  'Practical Dispenco guides for pharmacy onboarding, Excel/CSV catalog imports, thermal receipt printers, barcode scanners, and offline POS billing in Pakistan.',
  '/support',
);

const supportFaqs = [
  {
    question: 'How do I import my existing Excel medicine stock into Dispenco?',
    answer:
      'Save your Excel sheet as a CSV file, download Dispenco’s CSV template from Inventory Import, map your columns, and review the row validation preview before confirming.',
  },
  {
    question: 'What should I check if my barcode scanner or thermal printer is not behaving as expected?',
    answer:
      'Confirm your scanner types barcodes like a standard keyboard and verify paper size, margins, and headers/footers in your browser print dialog using a test receipt.',
  },
  {
    question: 'What happens to POS sales queued while offline?',
    answer:
      'Offline sales stay stored locally in that browser until connectivity returns. Keep the same device and browser without clearing site data, then sync pending sales once online.',
  },
] as const;

export default function SupportPage() {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: supportFaqs.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    })),
  };

  const jsonLd = serializeJsonLd([
    buildBreadcrumbSchema([
      { name: 'Home', href: '/' },
      { name: 'Help & Support', href: '/support' },
    ]),
    faqSchema,
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PublicPage
        eyebrow="Help & support"
        title="A little guidance goes a long way."
        description="Find a practical guide, work through the next step, or get in touch with the team."
        breadcrumb={
          <MarketingBreadcrumb items={[{ name: 'Home', href: '/' }, { name: 'Help & Support' }]} />
        }
        compactHeader
      >
        <SupportSearch />
        <section aria-labelledby="support-faq-heading" className="mt-12 space-y-5">
          <h2 id="support-faq-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Common Support Questions
          </h2>
          <Accordion
            type="single"
            collapsible
            className="rounded-2xl border border-border/80 bg-card px-6"
          >
            {supportFaqs.map((faq, index) => (
              <AccordionItem
                key={faq.question}
                value={`support-faq-${index}`}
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
        <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-2xl border bg-muted/15 p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="flex items-start gap-4">
            <LifeBuoy
              className="mt-1 size-5 shrink-0 text-primary dark:text-primary-foreground"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-base font-semibold">Need a hand with something specific?</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Contact us by email or WhatsApp with a little context about the issue.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" className="marketing-action shrink-0">
            <Link href="/contact">
              Contact support
              <ArrowUpRight className="marketing-arrow size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <Link
          href="/#faq"
          className="marketing-text-link mt-6 inline-flex items-center gap-2 rounded-md py-1 text-sm text-muted-foreground hover:text-foreground"
        >
          More questions? Read the FAQs
          <ArrowUpRight className="marketing-arrow size-3.5" aria-hidden="true" />
        </Link>
      </PublicPage>
    </>
  );
}
