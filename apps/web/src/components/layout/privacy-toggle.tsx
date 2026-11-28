'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { usePrivacyMode } from '@/context/privacy-context';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function PrivacyToggle({ className }: { className?: string }) {
  const { isPrivacyMode, togglePrivacyMode } = usePrivacyMode();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="size-8.5 rounded-lg text-muted-foreground opacity-50"
        aria-label="Privacy mode"
        disabled
      >
        <Eye className="size-4" />
      </Button>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={togglePrivacyMode}
          className={`size-8.5 rounded-lg transition-colors cursor-pointer ${
            isPrivacyMode
              ? 'text-primary bg-primary/10 hover:bg-primary/20 hover:text-primary border border-primary/25'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
          } ${className || ''}`}
          aria-label={isPrivacyMode ? 'Show sensitive metrics' : 'Hide sensitive metrics'}
          aria-pressed={isPrivacyMode}
        >
          {isPrivacyMode ? (
            <EyeOff className="size-4 text-primary animate-in fade-in zoom-in-95 duration-150" />
          ) : (
            <Eye className="size-4 text-muted-foreground hover:text-foreground animate-in fade-in zoom-in-95 duration-150" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="center" className="text-xs font-medium flex items-center gap-1.5">
        <span>{isPrivacyMode ? 'Show sensitive numbers' : 'Hide sensitive numbers (Counter Privacy)'}</span>
        <kbd className="px-1 py-0.5 rounded text-[10px] font-mono font-medium text-muted-foreground bg-muted border border-border/50">
          Alt+P
        </kbd>
      </TooltipContent>
    </Tooltip>
  );
}
