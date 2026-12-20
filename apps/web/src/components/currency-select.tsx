'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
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
 * Searchable regional currency combobox used across Onboarding, Store Settings,
 * and Branch Creation. Users can search by ISO code (INR, PKR, AED), currency
 * name (Rupee, Dirham), country (India, Kenya, Dubai), or region.
 */
export function CurrencySelect({
  id,
  value,
  onValueChange,
  triggerClassName,
  leadingIcon,
  disabled,
}: CurrencySelectProps) {
  const [open, setOpen] = useState(false);
  const normalized = normalizeCurrencyCode(value);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'flex w-full h-9 items-center justify-between gap-2 rounded-xl border border-border/80 bg-card hover:bg-muted/50 px-3 py-2 text-xs font-medium text-foreground whitespace-nowrap shadow-2xs transition-colors outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
            triggerClassName,
          )}
        >
          <span className="flex items-center gap-2 truncate">
            {leadingIcon}
            <span className="truncate">{getCurrencyLabel(normalized)}</span>
          </span>
          <ChevronDown
            className="pointer-events-none size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-60 p-0 rounded-xl overflow-hidden"
      >
        <Command>
          <CommandInput placeholder="Search currency or country..." />
          <CommandList className="max-h-64">
            <CommandEmpty>No matching currency found.</CommandEmpty>
            {CURRENCY_REGIONS.map((region) => {
              const items = SUPPORTED_CURRENCIES.filter((c) => c.region === region);
              if (items.length === 0) return null;
              return (
                <CommandGroup key={region} heading={region}>
                  {items.map((c) => {
                    const isSelected = c.code === normalized;
                    return (
                      <CommandItem
                        key={c.code}
                        value={`${c.code} ${c.label} ${c.region} ${c.keywords.join(' ')}`}
                        data-checked={isSelected}
                        onSelect={() => {
                          onValueChange(c.code);
                          setOpen(false);
                        }}
                        className="cursor-pointer"
                      >
                        <span className="truncate">{c.label}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
