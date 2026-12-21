'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import {
  Key,
  Trash2,
  ShieldCheck,
  Zap,
  Activity,
  Plus,
} from 'lucide-react';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TableSkeleton } from '@/components/ui/table-skeleton';
import { ApiKeyItem } from '@dispenco/types';
import { integrationsApi } from '../services/integrations-api';
import { getErrorMessage } from '@/lib/errors';

interface ApiKeysTableProps {
  keys: ApiKeyItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onOpenCreate: () => void;
}

export function isApiKeyExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() < Date.now();
}

export function ApiKeysTable({
  keys,
  isLoading,
  onRefresh,
  onOpenCreate,
}: ApiKeysTableProps) {
  const [keyToRevoke, setKeyToRevoke] = useState<ApiKeyItem | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const handleToggle = async (key: ApiKeyItem) => {
    if (isApiKeyExpired(key.expiresAt)) {
      toast.error('Expired keys cannot be reactivated. Generate a new key instead.');
      return;
    }

    setTogglingId(key.id);
    try {
      await integrationsApi.toggleKey(key.id);
      toast.success(key.isActive ? 'API key suspended' : 'API key activated');
      onRefresh();
    } catch (err) {
      toast.error('Failed to update API key status', {
        description: getErrorMessage(err),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleRevoke = async () => {
    if (!keyToRevoke) return;
    setIsRevoking(true);
    try {
      await integrationsApi.deleteKey(keyToRevoke.id);
      toast.success('API key permanently revoked');
      setKeyToRevoke(null);
      onRefresh();
    } catch (err) {
      toast.error('Failed to revoke API key', {
        description: getErrorMessage(err),
      });
    } finally {
      setIsRevoking(false);
    }
  };

  const formatTimestamp = (dateStr: string | null) => {
    if (!dateStr) return 'Never used';
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const renderExpiryBadge = (expiresAt: string | null) => {
    if (!expiresAt) {
      return (
        <span className="text-xs text-muted-foreground">No expiry</span>
      );
    }
    const expiry = new Date(expiresAt);
    if (expiry.getTime() < Date.now()) {
      return (
        <Badge variant="destructive" className="text-[10px] font-semibold">
          Expired
        </Badge>
      );
    }
    return (
      <span className="text-xs text-muted-foreground tabular-nums">
        {expiry.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })}
      </span>
    );
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
        <TableSkeleton rows={3} columns={5} />
      </div>
    );
  }

  if (keys.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border/80 px-6 py-4 bg-card/60">
        <EmptyState
          icon={Key}
          title="No API Keys Yet"
          description="Generate a scoped read-only API key to connect accounting software, BI dashboards, or an online storefront."
          action={
            <Button size="sm" onClick={onOpenCreate} className="h-9 gap-1.5 text-xs font-semibold shadow-xs">
              <Plus className="size-3.5" />
              <span>Generate API Key</span>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <>
      {/* Mobile API Key Card List (< md) */}
      <div className="md:hidden rounded-2xl border border-border/80 bg-card divide-y divide-border/60 overflow-hidden shadow-xs">
        {keys.map((k) => {
          const expired = isApiKeyExpired(k.expiresAt);
          const effectiveActive = k.isActive && !expired;
          return (
            <div
              key={k.id}
              className={`p-4 space-y-2.5 transition-opacity ${
                effectiveActive ? 'opacity-100' : 'opacity-75 hover:opacity-100'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Key className="size-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-foreground truncate">{k.name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground select-all truncate">
                      {k.keyPrefix}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Switch
                    checked={effectiveActive}
                    disabled={expired || togglingId === k.id}
                    onCheckedChange={() => void handleToggle(k)}
                    aria-label={`Toggle active status for ${k.name}`}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={() => setKeyToRevoke(k)}
                    aria-label={`Revoke ${k.name}`}
                    title="Revoke API key"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-2 border-t border-border/40 gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                    <Zap className="size-3 text-warning" aria-hidden="true" />
                    {k.rateLimit} req/min
                  </span>
                  <span className="text-border">•</span>
                  {renderExpiryBadge(k.expiresAt)}
                </div>

                <span className="text-muted-foreground">
                  Last: {formatTimestamp(k.lastUsedAt)}
                </span>
              </div>

              {k.permissions && k.permissions.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {k.permissions.map((p) => {
                    const cleanScope = p.replace('public:', '').replace(':read', '');
                    return (
                      <Badge
                        key={p}
                        variant="outline"
                        className="font-mono text-[10px] px-1.5 py-0 bg-background/80 gap-1"
                      >
                        <ShieldCheck className="size-2.5 text-primary" aria-hidden="true" />
                        {cleanScope}
                      </Badge>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block rounded-2xl border border-border/80 bg-card overflow-hidden shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent bg-muted/30">
              <TableHead className="pl-5 w-[240px]">Key Name &amp; Prefix</TableHead>
              <TableHead>Scopes</TableHead>
              <TableHead>Rate Limit</TableHead>
              <TableHead>Last Used</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead className="text-center w-[96px]">Status</TableHead>
              <TableHead className="text-right pr-5 w-[80px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {keys.map((k) => {
              const expired = isApiKeyExpired(k.expiresAt);
              const effectiveActive = k.isActive && !expired;
              return (
                <TableRow
                  key={k.id}
                  className={`transition-all ${
                    effectiveActive
                      ? 'hover:bg-muted/25'
                      : 'opacity-75 hover:opacity-100 hover:bg-muted/20'
                  }`}
                >
                  <TableCell className="pl-5">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                        <Key className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                        <span className="truncate">{k.name}</span>
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground select-all">
                        {k.keyPrefix}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-wrap gap-1 max-w-xs">
                      {k.permissions.map((p) => {
                        const cleanScope = p.replace('public:', '').replace(':read', '');
                        return (
                          <Badge
                            key={p}
                            variant="outline"
                            className="font-mono text-[10px] px-1.5 py-0 bg-background/80 gap-1"
                          >
                            <ShieldCheck className="size-2.5 text-primary" aria-hidden="true" />
                            {cleanScope}
                          </Badge>
                        );
                      })}
                    </div>
                  </TableCell>

                  <TableCell className="text-xs tabular-nums text-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="size-3 text-warning" aria-hidden="true" />
                      {k.rateLimit}/min
                    </span>
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Activity className="size-3 text-muted-foreground/70 shrink-0" aria-hidden="true" />
                      {formatTimestamp(k.lastUsedAt)}
                    </span>
                  </TableCell>

                  <TableCell>{renderExpiryBadge(k.expiresAt)}</TableCell>

                  <TableCell className="text-center">
                    <Switch
                      checked={effectiveActive}
                      disabled={expired || togglingId === k.id}
                      onCheckedChange={() => void handleToggle(k)}
                      aria-label={`Toggle active status for ${k.name}`}
                      title={
                        expired
                          ? 'Expired keys cannot be reactivated'
                          : effectiveActive
                            ? 'Suspend key'
                            : 'Activate key'
                      }
                    />
                  </TableCell>

                  <TableCell className="text-right pr-5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => setKeyToRevoke(k)}
                      aria-label={`Revoke ${k.name}`}
                      title="Revoke API key permanently"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Revocation Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(keyToRevoke)}
        onOpenChange={(open) => !open && setKeyToRevoke(null)}
        title={`Revoke "${keyToRevoke?.name ?? 'API Key'}"?`}
        description="Any external application, accounting sync, or script using this key will immediately lose access. This action cannot be undone."
        confirmLabel="Revoke Key"
        variant="destructive"
        isLoading={isRevoking}
        onConfirm={handleRevoke}
      />
    </>
  );
}
