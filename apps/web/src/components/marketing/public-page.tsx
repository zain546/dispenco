import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { marketingConfig } from './config';

export function publicPageMetadata(title: string, description: string, path: string): Metadata {
  return {
    metadataBase: new URL(marketingConfig.url),
    title: `${title} | Dispenco`,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} | Dispenco`,
      description,
      url: path,
      siteName: 'Dispenco',
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title: `${title} | Dispenco`, description },
  };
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
