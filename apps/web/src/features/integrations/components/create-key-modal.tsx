'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Key, ShieldCheck, Clock, Zap, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  CreateApiKeyPayload,
  CreateApiKeyResult,
  PublicApiScope,
  ALL_PUBLIC_API_SCOPES,
} from '@dispenco/types';
import { integrationsApi } from '../services/integrations-api';
import { getErrorMessage } from '@/lib/errors';

interface CreateKeyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (result: CreateApiKeyResult) => void;
}

const RATE_LIMIT_LABELS: Record<string, string> = {
  '30': '30 req / min (Strict)',
  '60': '60 req / min (Standard)',
  '120': '120 req / min (High)',
  '300': '300 req / min (Enterprise)',
};

const EXPIRY_LABELS: Record<string, string> = {
  '30': 'Expires in 30 days',
  '90': 'Expires in 90 days (Recommended)',
  '365': 'Expires in 1 year',
  never: 'Never expires',
};

export function CreateKeyModal({
  open,
  onOpenChange,
  onCreated,
}: CreateKeyModalProps) {
  const [name, setName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<PublicApiScope[]>([
    PublicApiScope.INVENTORY_READ,
    PublicApiScope.SALES_READ,
  ]);
  const [rateLimit, setRateLimit] = useState('60');
  const [expiresInDays, setExpiresInDays] = useState<string>('90');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleScope = (scope: PublicApiScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleSelectAllScopes = () => {
    if (selectedScopes.length === ALL_PUBLIC_API_SCOPES.length) {
      setSelectedScopes([]);
    } else {
      setSelectedScopes(ALL_PUBLIC_API_SCOPES.map((s) => s.scope));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('Please enter a descriptive name for this API key');
      return;
    }

    if (selectedScopes.length === 0) {
      toast.error('Select at least one permission scope for this key');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateApiKeyPayload = {
        name: name.trim(),
        permissions: selectedScopes,
        rateLimit: parseInt(rateLimit, 10) || 60,
        expiresInDays: expiresInDays === 'never' ? null : parseInt(expiresInDays, 10),
      };

      const result = await integrationsApi.createKey(payload);
      toast.success('API key generated');
      setName('');
      setSelectedScopes([PublicApiScope.INVENTORY_READ, PublicApiScope.SALES_READ]);
      setRateLimit('60');
      setExpiresInDays('90');
      onOpenChange(false);
      onCreated(result);
    } catch (err) {
      toast.error('Failed to create API key', {
        description: getErrorMessage(err),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !isSubmitting && onOpenChange(nextOpen)}>
      <DialogContent className="sm:max-w-xl w-full max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <form onSubmit={handleSubmit} className="space-y-5 min-w-0">
          <DialogHeader className="space-y-1 pr-6">
            <div className="flex items-center gap-2 text-primary">
              <Key className="size-4.5 shrink-0" aria-hidden="true" />
              <DialogTitle className="text-base sm:text-lg font-semibold text-foreground">
                Generate API Key
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              Create a read-only scoped credential for accounting software, BI dashboards, or an online store.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 min-w-0">
            {/* Key Name */}
            <div className="space-y-1.5">
              <Label htmlFor="key-name" className="text-xs font-semibold">
                Key Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="key-name"
                placeholder="e.g. QuickBooks Sync, Online Storefront"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                autoFocus
                required
                className="h-9 text-xs"
              />
            </div>

            {/* Permission Scopes */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                  <span>Permission Scopes ({selectedScopes.length} selected)</span>
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={handleSelectAllScopes}
                >
                  {selectedScopes.length === ALL_PUBLIC_API_SCOPES.length
                    ? 'Clear all'
                    : 'Select all'}
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {ALL_PUBLIC_API_SCOPES.map((scopeDef) => {
                  const isChecked = selectedScopes.includes(scopeDef.scope);
                  const checkboxId = `scope-${scopeDef.scope}`;
                  return (
                    <label
                      key={scopeDef.scope}
                      htmlFor={checkboxId}
                      className={`flex items-start gap-3 p-3 rounded-xl border text-xs transition-colors cursor-pointer ${
                        isChecked
                          ? 'border-primary/45 bg-primary/[0.06]'
                          : 'border-border/70 hover:border-border hover:bg-muted/30'
                      }`}
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={isChecked}
                        onCheckedChange={() => toggleScope(scopeDef.scope)}
                        className="mt-0.5 shrink-0"
                      />
                      <div className="space-y-0.5 flex-1 min-w-0 select-none">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-foreground">
                            {scopeDef.name}
                          </span>
                          <code className="font-mono text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                            {scopeDef.scope}
                          </code>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {scopeDef.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Limits & Expiry */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-border/60">
              <div className="space-y-1.5">
                <Label htmlFor="key-rate-limit" className="text-xs font-semibold flex items-center gap-1.5">
                  <Zap className="size-3.5 text-warning" aria-hidden="true" />
                  <span>Rate Limit</span>
                </Label>
                <Select value={rateLimit} onValueChange={setRateLimit}>
                  <SelectTrigger id="key-rate-limit" className="w-full h-9 text-xs">
                    <SelectValue>{RATE_LIMIT_LABELS[rateLimit] || `${rateLimit} req / min`}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30">30 req / min (Strict)</SelectItem>
                    <SelectItem value="60">60 req / min (Standard)</SelectItem>
                    <SelectItem value="120">120 req / min (High)</SelectItem>
                    <SelectItem value="300">300 req / min (Enterprise)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="key-expiry" className="text-xs font-semibold flex items-center gap-1.5">
                  <Clock className="size-3.5 text-primary" aria-hidden="true" />
                  <span>Expiration</span>
                </Label>
                <Select value={expiresInDays} onValueChange={setExpiresInDays}>
                  <SelectTrigger id="key-expiry" className="w-full h-9 text-xs">
                    <SelectValue>{EXPIRY_LABELS[expiresInDays] || EXPIRY_LABELS['90']}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30">Expires in 30 days</SelectItem>
                    <SelectItem value="90">Expires in 90 days (Recommended)</SelectItem>
                    <SelectItem value="365">Expires in 1 year</SelectItem>
                    <SelectItem value="never">Never expires</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 pt-3 border-t border-border/60">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="h-9 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting || !name.trim() || selectedScopes.length === 0}
              className="h-9 text-xs font-semibold min-w-28"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                  Generating...
                </>
              ) : (
                'Generate Key'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
