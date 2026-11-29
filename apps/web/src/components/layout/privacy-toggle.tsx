'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { usePrivacyMode } from '@/context/privacy-context';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function PrivacyToggle({ className }: { className?: string }) {
  const { isPrivacyMode, togglePrivacyMode } = usePrivacyMode();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="size-8.5 rounded-lg text-muted-foreground"
        aria-label="Privacy mode"
        disabled
      >
        <Eye className="size-4 opacity-50" />
      </Button>
    );
  }

  const label = isPrivacyMode ? 'Show amounts' : 'Hide amounts';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={togglePrivacyMode}
          aria-label={label}
          aria-pressed={isPrivacyMode}
          className={cn(
            'size-8.5 rounded-lg cursor-pointer transition-colors',
            isPrivacyMode
              ? 'text-primary bg-primary/10 hover:bg-primary/15 hover:text-primary'
              : 'text-muted-foreground hover:text-foreground',
            className
          )}
        >
          {isPrivacyMode ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs font-medium flex items-center gap-1.5">
        <span>{label}</span>
        <kbd className="px-1 py-0.5 rounded text-[10px] font-mono text-muted-foreground bg-muted border border-border/50">
          Alt+P
        </kbd>
      </TooltipContent>
    </Tooltip>
  );
}
