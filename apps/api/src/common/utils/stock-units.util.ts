/**
 * Shared dual-counter stock arithmetic for pharmacy batches tracking both
 * sealed packs (`quantityRemaining`) and opened-pack remainder (`looseUnitsRemaining`).
 */

import { BadRequestException } from '@nestjs/common';

export const MAX_PACK_SIZE = 100000;
export const PG_INT_MAX = 2147483647;

/**
 * Resolves a positive integer `packSize` from stored product JSON attributes
 * safely on read paths (defaulting to 1 if omitted or legacy non-numeric).
 */
export function getPackSizeFromAttributes(attributes: unknown): number {
  const rawAttr = (attributes as Record<string, unknown> | null | undefined)?.packSize;
  if (rawAttr === undefined || rawAttr === null || rawAttr === '') {
    return 1;
  }
  const raw = Number(rawAttr);
  return Number.isInteger(raw) && raw >= 1 && raw <= MAX_PACK_SIZE ? raw : 1;
}

/**
 * Validates an explicit `packSize` provided on product write/import payloads,
 * rejecting non-integers or out-of-range values with a clear 400 error.
 */
export function assertValidPackSizeInput(attributes: unknown): void {
  if (!attributes || typeof attributes !== 'object') {
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(attributes, 'packSize')) {
    return;
  }
  const rawAttr = (attributes as Record<string, unknown>).packSize;
  if (rawAttr === undefined || rawAttr === null || rawAttr === '') {
    return;
  }
  const raw = Number(rawAttr);
  if (!Number.isInteger(raw) || raw < 1 || raw > MAX_PACK_SIZE) {
    throw new BadRequestException(
      `Invalid packSize (${String(rawAttr)}): must be a whole integer between 1 and ${MAX_PACK_SIZE}.`,
    );
  }
}

/**
 * Total sellable single units across sealed packs plus any open-pack remainder.
 */
export function getBatchTotalUnits(
  batch: { quantityRemaining: number; looseUnitsRemaining?: number | null },
  packSize: number,
): number {
  const safePack = packSize > 0 ? packSize : 1;
  return (
    Math.max(0, Number(batch.quantityRemaining) || 0) * safePack +
    Math.max(0, Number(batch.looseUnitsRemaining ?? 0) || 0)
  );
}

/**
 * Equivalent fractional packs represented by `(quantityRemaining, looseUnitsRemaining)`
 * for accurate valuation, low-stock checks, and expiry risk forecasting.
 */
export function getBatchEquivalentPacks(
  batch: { quantityRemaining: number; looseUnitsRemaining?: number | null },
  packSize: number,
): number {
  const sealed = Math.max(0, Number(batch.quantityRemaining) || 0);
  const loose = Math.max(0, Number(batch.looseUnitsRemaining ?? 0) || 0);
  if (packSize <= 1) {
    return sealed + loose;
  }
  return sealed + loose / packSize;
}

/**
 * Computes how deducting `unitsToTake` loose units affects a single batch's
 * sealed pack count and opened-pack remainder without drifting or wasting packs.
 */
export function computeLooseDeduction(
  availablePacks: number,
  availableLoose: number,
  unitsToTake: number,
  packSize: number,
): {
  packsToDeduct: number;
  packsAfter: number;
  looseBefore: number;
  looseAfter: number;
} {
  const safePacks = Math.max(0, availablePacks);
  const safeLoose = Math.max(0, availableLoose);
  const safePackSize = packSize > 0 ? packSize : 1;
  const take = Math.max(0, unitsToTake);

  if (take <= safeLoose) {
    return {
      packsToDeduct: 0,
      packsAfter: safePacks,
      looseBefore: safeLoose,
      looseAfter: safeLoose - take,
    };
  }

  const needFromSealed = take - safeLoose;
  const packsToBreak = Math.ceil(needFromSealed / safePackSize);
  const looseAfter = packsToBreak * safePackSize - needFromSealed;

  return {
    packsToDeduct: packsToBreak,
    packsAfter: Math.max(0, safePacks - packsToBreak),
    looseBefore: safeLoose,
    looseAfter,
  };
}

/**
 * Restores `unitsToAdd` loose units into a batch, automatically rolling completed
 * packs (`>= packSize`) back into sealed `quantityRemaining`.
 */
export function addLooseUnitsToBatch(
  currentPacks: number,
  currentLoose: number,
  unitsToAdd: number,
  packSize: number,
): {
  packsToAdd: number;
  newQuantityRemaining: number;
  newLooseUnitsRemaining: number;
} {
  const safePacks = Math.max(0, currentPacks);
  const safeLoose = Math.max(0, currentLoose);
  const safeAdd = Math.max(0, unitsToAdd);
  const safePackSize = packSize > 0 ? packSize : 1;
  const totalLoose = safeLoose + safeAdd;

  if (safePackSize <= 1) {
    return {
      packsToAdd: totalLoose,
      newQuantityRemaining: safePacks + totalLoose,
      newLooseUnitsRemaining: 0,
    };
  }

  const packsToAdd = Math.floor(totalLoose / safePackSize);
  const newLooseUnitsRemaining = totalLoose % safePackSize;

  return {
    packsToAdd,
    newQuantityRemaining: safePacks + packsToAdd,
    newLooseUnitsRemaining,
  };
}
