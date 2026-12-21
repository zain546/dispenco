'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Key,
  Plus,
  RefreshCw,
  Code2,
  Copy,
  Check,
  Layers,
  Globe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { CreateApiKeyResult } from '@dispenco/types';
import { queryKeys } from '@/lib/query-keys';
import { useIntegrationKeys } from '../hooks/use-integrations-queries';
import { getPublicApiBaseUrl } from '../services/integrations-api';
import { ApiKeysTable, isApiKeyExpired } from './api-keys-table';
import { CreateKeyModal } from './create-key-modal';
import { KeyCreatedDialog } from './key-created-dialog';
import { ApiDocumentationView } from './api-documentation-view';
import { getErrorMessage } from '@/lib/errors';

export function IntegrationsHub() {
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createdResult, setCreatedResult] = useState<CreateApiKeyResult | null>(null);
  const [activeTab, setActiveTab] = useState<'keys' | 'docs'>('keys');
  const [docSubTab, setDocSubTab] = useState<'endpoints' | 'quickstart' | 'sandbox'>('endpoints');
  const [sessionTestKey, setSessionTestKey] = useState('');
  const [copiedBaseUrl, setCopiedBaseUrl] = useState(false);

  const {
    data: keys = [],
    isLoading,
    isFetching,
    error,
  } = useIntegrationKeys();

  useEffect(() => {
    if (error) {
      toast.error('Failed to load integration keys', {
        description: getErrorMessage(error),
      });
    }
  }, [error]);

  const fetchKeys = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.integrations.all });
  }, [queryClient]);

  const { activeKeysCount, expiredKeysCount } = useMemo(() => {
    let active = 0;
    let expired = 0;
    for (const key of keys) {
      if (isApiKeyExpired(key.expiresAt)) {
        expired += 1;
      } else if (key.isActive) {
        active += 1;
      }
    }
    return { activeKeysCount: active, expiredKeysCount: expired };
  }, [keys]);

  const baseUrl = getPublicApiBaseUrl();

  const handleCopyBaseUrl = async () => {
    try {
      await navigator.clipboard.writeText(baseUrl);
      setCopiedBaseUrl(true);
      setTimeout(() => setCopiedBaseUrl(false), 2000);
      toast.success('Base URL copied');
    } catch {
      toast.error('Failed to copy base URL');
    }
  };

  const handleTestCreatedKey = (rawKey: string) => {
    setSessionTestKey(rawKey);
    setCreatedResult(null);
    setDocSubTab('sandbox');
    setActiveTab('docs');
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            Developer API &amp; Credentials
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Connect your pharmacy data to accounting tools, BI dashboards, or an online store — intended for developers and IT teams.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchKeys()}
            disabled={isFetching}
            className="h-9 sm:h-8.5 px-3 gap-1.5 text-xs font-medium"
            title="Refresh API keys"
          >
            <RefreshCw className={`size-3.5 text-primary shrink-0 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="h-9 sm:h-8.5 px-3.5 gap-1.5 font-semibold text-xs flex-1 sm:flex-none"
          >
            <Plus className="size-3.5" />
            <span>Generate Key</span>
          </Button>
        </div>
      </div>

      {/* Minimalist 3-Column Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-border/80 bg-card p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground">Active Keys</p>
            <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
              {activeKeysCount}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {keys.length} total{expiredKeysCount > 0 ? ` • ${expiredKeysCount} expired` : ''}
            </p>
          </div>
          <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Key className="size-4" aria-hidden="true" />
          </div>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground">REST Endpoints</p>
            <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">7</p>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              Inventory, Sales, Ledger, Suppliers
            </p>
          </div>
          <div className="size-9 rounded-xl bg-muted text-muted-foreground flex items-center justify-center shrink-0">
            <Layers className="size-4" aria-hidden="true" />
          </div>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card p-3.5 sm:p-4 shadow-xs flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
              <Globe className="size-3 text-primary" aria-hidden="true" />
              <span>Public Base URL</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopyBaseUrl()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline shrink-0"
            >
              {copiedBaseUrl ? (
                <>
                  <Check className="size-3 text-success" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <code className="font-mono text-[11px] text-foreground bg-muted/60 px-2.5 py-1.5 rounded-lg border border-border/60 truncate block select-all">
            {baseUrl}
          </code>
        </div>
      </div>

      {/* Primary Sub Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as 'keys' | 'docs')}
        className="space-y-4"
      >
        <TabsList className="grid w-full sm:max-w-xs grid-cols-2 h-9 p-1 bg-muted/60 rounded-xl border border-border/60">
          <TabsTrigger
            value="keys"
            className="gap-1.5 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Key className="size-3.5" aria-hidden="true" />
            <span>API Keys ({keys.length})</span>
          </TabsTrigger>
          <TabsTrigger
            value="docs"
            className="gap-1.5 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Code2 className="size-3.5" aria-hidden="true" />
            <span>Docs &amp; Console</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="keys" className="mt-0">
          <ApiKeysTable
            keys={keys}
            isLoading={isLoading}
            onRefresh={() => void fetchKeys()}
            onOpenCreate={() => setIsCreateOpen(true)}
          />
        </TabsContent>

        <TabsContent value="docs" className="mt-0">
          <ApiDocumentationView
            apiKeys={keys}
            initialTestKey={sessionTestKey}
            initialSubTab={docSubTab}
          />
        </TabsContent>
      </Tabs>

      {/* Generate Key Modal */}
      <CreateKeyModal
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onCreated={(result) => {
          void fetchKeys();
          setCreatedResult(result);
        }}
      />

      {/* Reveal Key Once Dialog */}
      <KeyCreatedDialog
        result={createdResult}
        onClose={() => setCreatedResult(null)}
        onTestInConsole={handleTestCreatedKey}
      />
    </div>
  );
}
