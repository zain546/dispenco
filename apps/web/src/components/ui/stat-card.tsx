'use client';

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { usePrivacyMode } from '@/context/privacy-context';
import { PRIVACY_MASK } from '@/components/ui/sensitive-value';

export interface StatCardProps {
  label?: string;
  title?: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  /** Caption shown instead of `caption` while Privacy Mode is on. */
  maskedCaption?: React.ReactNode;
  icon?: LucideIcon;
  variant?: 'default' | 'destructive' | 'success' | 'warning';
  isLoading?: boolean;
  /** Masks the main value while Privacy Mode is on. */
  isSensitive?: boolean;
  className?: string;
}

const CURRENCY_RE = /^([+-]?)\s*([A-Z]{3})\s*([+-]?)(.+)$/;

function renderValue(value: React.ReactNode) {
  if (typeof value === 'string') {
    const match = value.match(CURRENCY_RE);
    if (match) {
      const sign = match[1] || match[3] || '';
      const prefix = sign ? `${sign}${match[2]}` : match[2];
      return (
        <span className="inline-flex flex-wrap items-baseline gap-x-1 break-words">
          <span className="text-xs font-normal tracking-normal text-muted-foreground shrink-0">{prefix}</span>
          <span className="break-all sm:break-normal">{match[4].trim()}</span>
        </span>
      );
    }
  }
  return value;
}

function renderMaskedValue(value: React.ReactNode) {
  // Keep the currency code (never the sign) so the card still reads as money.
  const currency = typeof value === 'string' ? value.match(CURRENCY_RE)?.[2] : undefined;
  return (
    <span
      role="img"
      aria-label="Hidden"
      className="inline-flex h-[1em] items-center gap-x-1.5 select-none"
    >
      {currency && (
        <span className="text-xs font-normal tracking-normal text-muted-foreground">{currency}</span>
      )}
      <span className="text-[0.72em] font-mono font-medium tracking-[0.16em] text-muted-foreground/70 translate-y-[0.14em]">
        {PRIVACY_MASK}
      </span>
    </span>
  );
}

export function StatCard({
  label,
  title,
  value,
  caption,
  maskedCaption,
  icon: Icon,
  variant = 'default',
  isLoading = false,
  isSensitive = false,
  className,
}: StatCardProps) {
  const { isPrivacyMode } = usePrivacyMode();
  const displayLabel = label || title || '';
  const isValueMasked = isSensitive && isPrivacyMode;
  // Tone (green / red) would reveal profit vs loss, so stay neutral while masked.
  const tone = isValueMasked ? 'default' : variant;
  const effectiveCaption = isPrivacyMode && maskedCaption !== undefined ? maskedCaption : caption;

  const iconBgClass = {
    default: 'bg-muted/80 text-muted-foreground border-border/40',
    destructive: 'bg-destructive/10 text-destructive border-destructive/20',
    success: 'bg-success/10 text-success border-success/20',
    warning: 'bg-warning/10 text-warning border-warning/20',
  }[tone];

  const statusDotClass = {
    default: 'bg-muted-foreground/30',
    destructive: 'bg-destructive',
    success: 'bg-success',
    warning: 'bg-warning',
  }[tone];

  return (
    <Card
      className={cn(
        'rounded-2xl border-border/80 bg-card hover:border-border transition-all duration-200 shadow-xs',
        className
      )}
    >
      <CardContent className="p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 h-full">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {Icon && (
              <div
                className={cn(
                  'size-6.5 rounded-lg flex items-center justify-center shrink-0 border transition-colors',
                  iconBgClass
                )}
              >
                <Icon className="size-3.5" />
              </div>
            )}
            <p className="text-micro font-medium uppercase tracking-wider text-muted-foreground truncate">
              {displayLabel}
            </p>
          </div>
          {tone !== 'default' && (
            <span className={cn('size-1.5 rounded-full shrink-0', statusDotClass)} />
          )}
        </div>

        {isLoading ? (
          <div className="space-y-1.5 pt-0.5">
            <Skeleton className="h-7 sm:h-8 w-24 sm:w-28" />
            {caption && <Skeleton className="h-3 w-28 sm:w-36" />}
          </div>
        ) : (
          <div className="space-y-1 min-w-0">
            <div className="text-xl xs:text-2xl sm:text-3xl font-semibold tracking-tight text-foreground tabular-nums leading-none break-words">
              {isValueMasked ? renderMaskedValue(value) : renderValue(value)}
            </div>
            {effectiveCaption && (
              <div className="text-micro text-muted-foreground/90 leading-tight">
                {effectiveCaption}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
