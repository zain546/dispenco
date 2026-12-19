import type { EffectiveSubscriptionStatus } from '@dispenco/types';
import { StatusBadge, type StatusBadgeVariant } from '@/components/ui/status-badge';

const SUB_STATUS_MAP: Record<
  EffectiveSubscriptionStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  ACTIVE: { label: 'Active', variant: 'success' },
  TRIALING: { label: 'Trial', variant: 'info' },
  PAST_DUE: { label: 'Past Due', variant: 'warning' },
  EXPIRED: { label: 'Expired', variant: 'destructive' },
  CANCELED: { label: 'Canceled', variant: 'neutral' },
};

export function SubscriptionStatusBadge({
  status,
  daysRemaining,
}: {
  status: EffectiveSubscriptionStatus;
  daysRemaining?: number;
}) {
  const config = SUB_STATUS_MAP[status] ?? { label: status, variant: 'neutral' as const };
  const isExpiringSoon =
    daysRemaining !== undefined &&
    daysRemaining > 0 &&
    daysRemaining <= 7 &&
    (status === 'TRIALING' || status === 'ACTIVE');

  return (
    <StatusBadge
      variant={isExpiringSoon ? 'warning' : config.variant}
      label={
        daysRemaining !== undefined && (status === 'TRIALING' || status === 'ACTIVE')
          ? `${config.label} • ${daysRemaining}d`
          : config.label
      }
    />
  );
}

const INVOICE_STATUS_MAP: Record<string, { label: string; variant: StatusBadgeVariant }> = {
  PAID: { label: 'Paid', variant: 'success' },
  PENDING: { label: 'Pending', variant: 'warning' },
  FAILED: { label: 'Failed', variant: 'destructive' },
  EXPIRED: { label: 'Expired', variant: 'neutral' },
  REFUNDED: { label: 'Refunded', variant: 'info' },
};

export function InvoiceStatusBadge({ status }: { status: string }) {
  const config = INVOICE_STATUS_MAP[status] ?? { label: status, variant: 'neutral' as const };
  return <StatusBadge variant={config.variant} label={config.label} />;
}

export function formatAuditAction(action: string): string {
  const map: Record<string, string> = {
    SUBSCRIPTION_EXTEND_TRIAL: 'Extended Trial',
    SUBSCRIPTION_RENEW: 'Renewed Subscription',
    SUBSCRIPTION_UPDATE_STATUS: 'Updated Status',
    USER_TOGGLE_ACTIVE: 'Toggled User Active',
    USER_REVOKE_SESSIONS: 'Revoked Sessions',
    SYSTEM_RETRY_FAILED_JOBS: 'Retried Failed Jobs',
    SYSTEM_CLEAN_FAILED_JOBS: 'Cleared Failed Jobs',
    SYSTEM_TRIGGER_SCAN: 'Triggered System Scan',
  };
  return map[action] || action;
}

export function buildWhatsAppLink(phone: string | null | undefined, message?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${text}`;
}

export function formatAdminDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatAdminDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
