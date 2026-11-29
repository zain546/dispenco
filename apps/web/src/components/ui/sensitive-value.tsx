'use client';

import React from 'react';
import { usePrivacyMode } from '@/context/privacy-context';
import { cn } from '@/lib/utils';

export const PRIVACY_MASK = '****';

/**
 * Renders a financial value, or a subtle fixed-width mask when Privacy Mode is on.
 * Signs and currency are dropped while masked so gains and losses can't be told apart.
 */
export function SensitiveValue({
  children,
  className,
  maskClassName,
}: {
  children: React.ReactNode;
  className?: string;
  maskClassName?: string;
}) {
  const { isPrivacyMode } = usePrivacyMode();

  if (!isPrivacyMode) {
    return className ? <span className={className}>{children}</span> : <>{children}</>;
  }

  return (
    <span
      role="img"
      aria-label="Hidden"
      title="Hidden by privacy mode"
      className={cn(
        'inline-block select-none font-mono font-medium tracking-[0.14em] text-muted-foreground/70 translate-y-[0.08em] no-underline',
        maskClassName
      )}
    >
      {PRIVACY_MASK}
    </span>
  );
}
