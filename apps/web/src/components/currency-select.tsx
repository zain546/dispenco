'use client';

import React from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  CURRENCY_REGIONS,
  SUPPORTED_CURRENCIES,
  getCurrencyLabel,
  normalizeCurrencyCode,
} from '@/lib/currency';
import { cn } from '@/lib/utils';

interface CurrencySelectProps {
  id?: string;
  value: string;
  onValueChange: (code: string) => void;
  triggerClassName?: string;
  leadingIcon?: React.ReactNode;
  disabled?: boolean;
}

/**
 * Shared regional currency picker used across Onboarding, Store Settings,
 * and Branch Creation. Renders explicit `<SelectValue>` children so Radix
 * always displays the active currency label across async updates and remounts.
 */
export function CurrencySelect({
  id,
  value,
  onValueChange,
  triggerClassName,
  leadingIcon,
  disabled,
}: CurrencySelectProps) {
  const normalized = normalizeCurrencyCode(value);

  return (
    <Select
      value={normalized}
      onValueChange={(val) => onValueChange(normalizeCurrencyCode(val))}
      disabled={disabled}
    >
      <SelectTrigger id={id} className={cn('w-full h-9 text-xs', triggerClassName)}>
        <div className="flex items-center gap-2 truncate">
          {leadingIcon}
          <SelectValue placeholder="Select currency">
            {getCurrencyLabel(normalized)}
          </SelectValue>
        </div>
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {CURRENCY_REGIONS.map((region) => {
          const items = SUPPORTED_CURRENCIES.filter((c) => c.region === region);
          if (items.length === 0) return null;
          return (
            <SelectGroup key={region}>
              <SelectLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                {region}
              </SelectLabel>
              {items.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectGroup>
          );
        })}
      </SelectContent>
    </Select>
  );
}
