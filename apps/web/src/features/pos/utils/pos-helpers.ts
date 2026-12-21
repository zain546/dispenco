import type { ProductData } from '@/features/inventory/services/products-api';
import type { TaxRateData } from '@/features/settings/services/tax-rates-api';
import type { CartItem, UnitType, ExpiryBadgeInfo } from '../types/pos-types';
import { formatCurrency } from '@/lib/format';

export const getPackSize = (product: ProductData): number => {
  const attrs = (product.attributes || {}) as Record<string, unknown>;
  const raw = Number(attrs.packSize);
  return Number.isInteger(raw) && raw > 0 ? raw : 1;
};

export const isMultiUnitPackage = (product: ProductData): boolean =>
  getPackSize(product) > 1;

export const getSingleUnitPrice = (product: ProductData): number => {
  const boxPrice = product.latestSellPrice ?? 0;
  const packSize = getPackSize(product);
  return packSize > 0 ? Number((boxPrice / packSize).toFixed(2)) : boxPrice;
};

// Validate that an entered doctor prescriber name has an actual name beyond "Dr.", "Dr", or "Self"
export const isValidDoctorName = (name?: string | null): boolean => {
  if (!name) return false;
  const trimmed = name.trim();
  if (!trimmed || trimmed.toLowerCase() === 'self') return false;
  const withoutPrefix = trimmed.replace(/^(dr\.?|doctor)\s*/i, '').trim();
  return withoutPrefix.length >= 2;
};

export const getProductExpiryStatus = (dateStr?: string | null): ExpiryBadgeInfo | null => {
  if (!dateStr) return null;
  const expiry = new Date(dateStr);
  if (isNaN(expiry.getTime())) return null;

  const now = new Date();
  const diffTime = expiry.getTime() - now.getTime();
  const isPast = diffTime <= 0;
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  const formattedDate = expiry.toLocaleDateString('en-GB', {
    month: 'short',
    year: '2-digit',
  });

  if (isPast || daysRemaining < 0) {
    return { isExpired: true, isNearExpiry: false, formattedDate, daysRemaining: Math.min(0, daysRemaining) };
  }

  if (daysRemaining <= 30) {
    return { isExpired: false, isNearExpiry: true, formattedDate, daysRemaining };
  }

  return null;
};

// Calculate total single units (tablets) already committed in cart for a product
export const getCommittedUnitsInCart = (
  cartItems: CartItem[],
  productId: string,
  packSize: number,
  excludeIndex: number = -1
): number => {
  return cartItems.reduce((total, item, idx) => {
    if (idx === excludeIndex || item.product.id !== productId) return total;
    const itemUnits = item.unitType === 'UNIT' ? item.quantity : item.quantity * packSize;
    return total + itemUnits;
  }, 0);
};

// Resolve sellable (non-expired) stock count for POS dispensing & cart allocation
export const getSellableStock = (product: ProductData): number => {
  if (Array.isArray(product.batches) && product.batches.length > 0) {
    const now = Date.now();
    const liveBatchSellable = product.batches.reduce((sum, b) => {
      if (b.quantityRemaining > 0 && new Date(b.expiryDate).getTime() > now) {
        return sum + b.quantityRemaining;
      }
      return sum;
    }, 0);
    if (product.sellableStock !== undefined && product.sellableStock !== null) {
      return Math.min(Math.max(0, product.sellableStock), liveBatchSellable);
    }
    return liveBatchSellable;
  }
  const expiry = getProductExpiryStatus(product.nearestExpiryDate);
  if (expiry?.isExpired) {
    return 0;
  }
  if (product.sellableStock !== undefined && product.sellableStock !== null) {
    return Math.max(0, product.sellableStock);
  }
  return Math.max(0, product.totalStock ?? 0);
};

// Resolve expired stock count sitting in active batches
export const getExpiredStock = (product: ProductData): number => {
  if (Array.isArray(product.batches) && product.batches.length > 0) {
    const now = Date.now();
    const liveBatchExpired = product.batches.reduce((sum, b) => {
      if (b.quantityRemaining > 0 && new Date(b.expiryDate).getTime() <= now) {
        return sum + b.quantityRemaining;
      }
      return sum;
    }, 0);
    if (product.expiredStock !== undefined && product.expiredStock !== null) {
      return Math.max(Math.max(0, product.expiredStock), liveBatchExpired);
    }
    return liveBatchExpired;
  }
  const expiry = getProductExpiryStatus(product.nearestExpiryDate);
  if (expiry?.isExpired) {
    return Math.max(0, product.expiredStock ?? product.totalStock ?? 0);
  }
  if (product.expiredStock !== undefined && product.expiredStock !== null) {
    return Math.max(0, product.expiredStock);
  }
  return 0;
};

// Resolve sellable (non-expired) loose remainder units opened across batches
export const getSellableLooseUnits = (product: ProductData): number => {
  if (Array.isArray(product.batches) && product.batches.length > 0) {
    const now = Date.now();
    return product.batches.reduce((sum, b) => {
      if ((b.looseUnitsRemaining ?? 0) > 0 && new Date(b.expiryDate).getTime() > now) {
        return sum + (b.looseUnitsRemaining ?? 0);
      }
      return sum;
    }, 0);
  }
  const expiry = getProductExpiryStatus(product.nearestExpiryDate);
  if (expiry?.isExpired) {
    return 0;
  }
  return Math.max(0, product.sellableLooseUnitsRemaining ?? 0);
};

// Total sellable single units across sealed packs plus opened-pack loose remainder
export const getTotalSellableUnits = (product: ProductData): number => {
  const packSize = getPackSize(product);
  return getSellableStock(product) * packSize + getSellableLooseUnits(product);
};

// Calculate maximum allowed quantity for a given unitType considering sealed packs + loose remainder
export const getMaxAllowedQuantity = (
  cartItems: CartItem[],
  product: ProductData,
  unitType: UnitType,
  excludeIndex: number = -1
): { maxAllowed: number; totalAvailableUnits: number; committedUnits: number; remainingUnits: number } => {
  const packSize = getPackSize(product);
  const sellableStockBoxes = getSellableStock(product);
  const sellableLooseUnits = getSellableLooseUnits(product);
  const totalAvailableUnits = sellableStockBoxes * packSize + sellableLooseUnits;

  let otherBoxCommitted = 0;
  let otherUnitCommitted = 0;
  cartItems.forEach((item, idx) => {
    if (idx === excludeIndex || item.product.id !== product.id) return;
    if (item.unitType === 'UNIT') {
      otherUnitCommitted += item.quantity;
    } else {
      otherBoxCommitted += item.quantity;
    }
  });

  const committedUnits = otherBoxCommitted * packSize + otherUnitCommitted;
  const remainingUnits = Math.max(0, totalAvailableUnits - committedUnits);

  // When FEFO batch pools exist, simulate other cart lines in cart order to capture batch splits
  if (Array.isArray(product.batches) && product.batches.length > 0) {
    const nowMs = Date.now();
    const pools = [...product.batches]
      .filter(
        (b) =>
          new Date(b.expiryDate).getTime() > nowMs &&
          (b.quantityRemaining > 0 || (b.looseUnitsRemaining ?? 0) > 0),
      )
      .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime())
      .map((b) => ({
        sealed: Math.max(0, b.quantityRemaining),
        loose: Math.max(0, b.looseUnitsRemaining ?? 0),
      }));

    cartItems.forEach((item, idx) => {
      if (idx === excludeIndex || item.product.id !== product.id) return;
      let qty = Math.max(0, item.quantity);
      if (item.unitType === 'UNIT') {
        for (const pool of pools) {
          if (qty <= 0) break;
          const avail = pool.sealed * packSize + pool.loose;
          if (avail <= 0) continue;
          const take = Math.min(avail, qty);
          if (take <= pool.loose) {
            pool.loose -= take;
          } else {
            const needSealed = take - pool.loose;
            const broken = Math.ceil(needSealed / packSize);
            pool.sealed = Math.max(0, pool.sealed - broken);
            pool.loose = broken * packSize - needSealed;
          }
          qty -= take;
        }
      } else {
        for (const pool of pools) {
          if (qty <= 0) break;
          if (pool.sealed <= 0) continue;
          const take = Math.min(pool.sealed, qty);
          pool.sealed -= take;
          qty -= take;
        }
      }
    });

    const simulatedRemainingBoxes = pools.reduce((s, p) => s + p.sealed, 0);
    const simulatedRemainingUnits = pools.reduce(
      (s, p) => s + p.sealed * packSize + p.loose,
      0,
    );
    return {
      maxAllowed: unitType === 'UNIT' ? simulatedRemainingUnits : simulatedRemainingBoxes,
      totalAvailableUnits,
      committedUnits,
      remainingUnits: simulatedRemainingUnits,
    };
  }

  if (unitType === 'UNIT') {
    return { maxAllowed: remainingUnits, totalAvailableUnits, committedUnits, remainingUnits };
  }

  // Sealed Box/Pack sales cannot consume opened loose remainder — only unbroken sealed packs
  const sealedAfterOtherBoxes = Math.max(0, sellableStockBoxes - otherBoxCommitted);
  const extraSealedNeededByUnits =
    otherUnitCommitted <= sellableLooseUnits
      ? 0
      : Math.ceil((otherUnitCommitted - sellableLooseUnits) / packSize);
  const maxAllowed = Math.max(0, sealedAfterOtherBoxes - extraSealedNeededByUnits);

  return { maxAllowed, totalAvailableUnits, committedUnits, remainingUnits };
};

export const getKhataBalanceBadge = (creditBalance: number, currency?: string) => {
  const num = Number(creditBalance) || 0;
  const fmt = (val: number) => formatCurrency(val, currency ? { currency } : undefined);
  if (num > 0) {
    return {
      label: `Debt: ${fmt(num)}`,
      variant: 'destructive' as const,
      className: 'bg-destructive/15 text-destructive border-destructive/30 font-semibold',
    };
  }
  if (num < 0) {
    return {
      label: `Advance: ${fmt(Math.abs(num))}`,
      variant: 'secondary' as const,
      className: 'bg-success/15 text-success border-success/30 font-semibold',
    };
  }
  return {
    label: `Settled: ${fmt(0)}`,
    variant: 'secondary' as const,
    className: 'bg-muted text-muted-foreground font-medium',
  };
};

export interface ResolveTaxRateOptions {
  taxRates?: TaxRateData[];
  storeTaxRate?: number | null;
}

export const resolveTaxRateFromCode = (
  taxCode?: string | null,
  options?: ResolveTaxRateOptions,
): number => {
  const taxRates = options?.taxRates ?? [];
  const storeTaxRate = Number(options?.storeTaxRate ?? 0);

  if (taxCode && taxCode.trim()) {
    const clean = taxCode.toUpperCase().trim();
    const matched = taxRates.find((tr) => tr.code.toUpperCase().trim() === clean);
    if (matched) {
      return Number(matched.ratePercent ?? 0);
    }

    switch (clean) {
      case 'EXEMPT':
      case 'ZERO':
        return 0;
      case 'REDUCED_5':
      case 'REDUCED':
        return 5;
      case 'STANDARD':
      case 'GST_18':
      case 'GST18':
      case 'DEFAULT':
        return 18;
      default:
        return 0;
    }
  }

  if (Number.isFinite(storeTaxRate) && storeTaxRate > 0) {
    return storeTaxRate;
  }

  const tenantDefault = taxRates.find((tr) => tr.isDefault);
  if (tenantDefault) {
    return Number(tenantDefault.ratePercent ?? 0);
  }

  return 0;
};
