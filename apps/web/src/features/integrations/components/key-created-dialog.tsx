'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  AlertTriangle,
  Terminal,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CreateApiKeyResult } from '@dispenco/types';
import { getPublicApiBaseUrl } from '../services/integrations-api';

interface KeyCreatedDialogProps {
  result: CreateApiKeyResult | null;
  onClose: () => void;
  onTestInConsole?: (rawKey: string) => void;
}

export function KeyCreatedDialog({
  result,
  onClose,
  onTestInConsole,
}: KeyCreatedDialogProps) {
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [isRevealed, setIsRevealed] = useState(true);

  if (!result) return null;

  const rawKey = result.rawKey;
  const baseUrl = getPublicApiBaseUrl();
  const curlExample = `curl -X GET "${baseUrl}/ping" \\\n  -H "x-api-key: ${rawKey}"`;

  const copyToClipboard = async (text: string, isSnippet = false) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isSnippet) {
        setCopiedCurl(true);
        setTimeout(() => setCopiedCurl(false), 2000);
      } else {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      }
      toast.success(isSnippet ? 'cURL command copied' : 'API key copied to clipboard');
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  return (
    <Dialog open={Boolean(result)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-xl w-full overflow-x-hidden"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="space-y-1.5 min-w-0 pr-6">
          <div className="flex items-center gap-2 text-success">
            <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
            <DialogTitle className="text-base sm:text-lg font-semibold text-foreground">
              API Key Generated
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Your credential for{' '}
            <span className="font-semibold text-foreground">{result.apiKey.name}</span> is ready.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1 min-w-0">
          {/* One-Time Security Warning */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl border border-warning/30 bg-warning/10 text-xs">
            <AlertTriangle className="size-4 shrink-0 text-warning mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold text-foreground">Copy your secret key now</p>
              <p className="text-muted-foreground leading-relaxed">
                For security, we only store a one-way hash and you will{' '}
                <strong className="text-foreground">never see this key again</strong> after closing
                this dialog.
              </p>
            </div>
          </div>

          {/* Secret Key Display */}
          <div className="space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-muted-foreground">Integration Secret Key</span>
              <button
                type="button"
                onClick={() => setIsRevealed((prev) => !prev)}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                {isRevealed ? (
                  <>
                    <EyeOff className="size-3.5" aria-hidden="true" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <Eye className="size-3.5" aria-hidden="true" />
                    <span>Reveal</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
              <div className="flex-1 min-w-0 font-mono text-xs px-3 py-2.5 bg-muted/60 rounded-xl border border-border/80 select-all break-all leading-relaxed text-foreground">
                {isRevealed ? rawKey : '••••••••••••••••••••••••••••••••••••••••'}
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void copyToClipboard(rawKey)}
                className="h-9 sm:h-10 px-3.5 gap-1.5 text-xs font-semibold shrink-0 w-full sm:w-auto"
              >
                {copiedKey ? (
                  <>
                    <Check className="size-3.5 text-success" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy Key</span>
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Metadata Badges */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
            <span className="text-muted-foreground font-medium mr-1">Scopes:</span>
            {result.apiKey.permissions.map((perm) => (
              <Badge
                key={perm}
                variant="outline"
                className="font-mono text-[11px] bg-background/80 gap-1"
              >
                <ShieldCheck className="size-3 text-primary shrink-0" aria-hidden="true" />
                <span>{perm}</span>
              </Badge>
            ))}
            <Badge variant="secondary" className="text-[11px] tabular-nums">
              {result.apiKey.rateLimit} req/min
            </Badge>
          </div>

          {/* Quick Verification cURL */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <Terminal className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>Quick Verification</span>
              </span>
              <button
                type="button"
                onClick={() => void copyToClipboard(curlExample, true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
              >
                {copiedCurl ? (
                  <>
                    <Check className="size-3 text-success" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span>Copy cURL</span>
                  </>
                )}
              </button>
            </div>
            <pre className="w-full max-w-full p-3 bg-zinc-950 text-zinc-100 rounded-xl text-[11px] font-mono overflow-x-auto whitespace-pre-wrap break-all leading-relaxed border border-border/50 select-all">
              {curlExample}
            </pre>
          </div>
        </div>

        <DialogFooter className="border-t border-border/60 pt-3 flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
          {onTestInConsole ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onTestInConsole(rawKey)}
              className="w-full sm:w-auto h-9 gap-1.5 text-xs"
            >
              <Terminal className="size-3.5 text-primary" />
              <span>Test in Console</span>
            </Button>
          ) : (
            <div />
          )}
          <Button
            type="button"
            size="sm"
            onClick={onClose}
            className="w-full sm:w-auto h-9 text-xs font-semibold"
          >
            I&apos;ve Saved My Key
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
