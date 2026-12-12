/**
 * Shared dual-counter stock arithmetic for pharmacy batches tracking both
 * sealed packs (`quantityRemaining`) and opened-pack remainder (`looseUnitsRemaining`).
 */

/**
 * Resolves a positive integer `packSize` from a product's JSON attributes, defaulting to 1.
 */
export function getPackSizeFromAttributes(attributes: unknown): number {
  const raw = Number((attributes as Record<string, unknown> | null | undefined)?.packSize);
  return Number.isInteger(raw) && raw > 0 ? raw : 1;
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
