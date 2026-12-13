const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        esModuleInterop: true,
      },
      fileName: filename,
    }).outputText,
    filename,
  );

require('reflect-metadata');
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  assertValidPackSizeInput,
  computeLooseDeduction,
  addLooseUnitsToBatch,
  getBatchTotalUnits,
  getBatchEquivalentPacks,
  getPackSizeFromAttributes,
} = require('../src/common/utils/stock-units.util.ts');
const { InventoryService } = require('../src/modules/inventory/inventory.service.ts');
const { SalesService } = require('../src/modules/sales/sales.service.ts');

describe('Dual-Counter Loose Units Inventory & POS Math', () => {
  test('1. Exact pack + loose remainder arithmetic for 1 Pack + 1 Unit on 124 Packs (packSize=30)', () => {
    // Sell 1 Pack -> 123 Packs, 0 Loose; then sell 1 Unit -> breaks 1 pack leaving 122 Packs, 29 Loose
    const afterUnit1 = computeLooseDeduction(123, 0, 1, 30);
    assert.deepEqual(afterUnit1, {
      packsToDeduct: 1,
      packsAfter: 122,
      looseBefore: 0,
      looseAfter: 29,
    });

    // Next customer buys 1 Unit -> consumes from open remainder without breaking another sealed pack
    const afterUnit2 = computeLooseDeduction(afterUnit1.packsAfter, afterUnit1.looseAfter, 1, 30);
    assert.deepEqual(afterUnit2, {
      packsToDeduct: 0,
      packsAfter: 122,
      looseBefore: 29,
      looseAfter: 28,
    });

    // Next customer buys 30 Units -> uses remaining 28 loose + breaks 1 sealed pack leaving 28 loose
    const afterMixed = computeLooseDeduction(afterUnit2.packsAfter, afterUnit2.looseAfter, 30, 30);
    assert.deepEqual(afterMixed, {
      packsToDeduct: 1,
      packsAfter: 121,
      looseBefore: 28,
      looseAfter: 28,
    });

    assert.equal(getBatchTotalUnits({ quantityRemaining: 122, looseUnitsRemaining: 29 }, 30), 3689);
    assert.equal(getBatchEquivalentPacks({ quantityRemaining: 122, looseUnitsRemaining: 15 }, 30), 122.5);
  });

  test('2. Returning loose units rolls completed packs back into sealed quantityRemaining', () => {
    // 122 Packs + 29 Loose + 1 returned Unit => 123 Packs + 0 Loose
    const restored1 = addLooseUnitsToBatch(122, 29, 1, 30);
    assert.deepEqual(restored1, {
      packsToAdd: 1,
      newQuantityRemaining: 123,
      newLooseUnitsRemaining: 0,
    });

    // 121 Packs + 28 Loose + 35 returned Units => 63 total loose => +2 Packs, 3 Loose
    const restored2 = addLooseUnitsToBatch(121, 28, 35, 30);
    assert.deepEqual(restored2, {
      packsToAdd: 2,
      newQuantityRemaining: 123,
      newLooseUnitsRemaining: 3,
    });
  });

  test('3. InventoryService.selectBatchesForSale allocates 1 Pack + 1 Unit and multi-batch FEFO loose remainder cleanly', async () => {
    const inv = new InventoryService({}, {}, {});
    const product = { id: 'prod-1', name: 'Augmentin 625mg', unit: 'Pack', attributes: { packSize: 30 } };
    const preloadedBatches = [
      {
        id: 'batch-1',
        productId: 'prod-1',
        batchNumber: 'BN-01',
        expiryDate: new Date('2027-06-01'),
        costPrice: 400,
        sellPrice: 560,
        quantityRemaining: 124,
        looseUnitsRemaining: 0,
      },
    ];

    const packAlloc = await inv.selectBatchesForSale(
      'tenant-1',
      'prod-1',
      1,
      'store-1',
      false,
      undefined,
      product,
      preloadedBatches,
      'PACK',
      30,
    );
    assert.equal(packAlloc.allocations[0].quantityToDeduct, 1);
    assert.equal(preloadedBatches[0].quantityRemaining, 123);
    assert.equal(preloadedBatches[0].looseUnitsRemaining, 0);

    const unitAlloc = await inv.selectBatchesForSale(
      'tenant-1',
      'prod-1',
      1,
      'store-1',
      false,
      undefined,
      product,
      preloadedBatches,
      'UNIT',
      30,
    );
    assert.equal(unitAlloc.allocations[0].quantityToDeduct, 1);
    assert.equal(unitAlloc.allocations[0].looseUnitsDeducted, 1);
    assert.equal(unitAlloc.allocations[0].looseUnitsRemainingAfter, 29);
    assert.equal(preloadedBatches[0].quantityRemaining, 122);
    assert.equal(preloadedBatches[0].looseUnitsRemaining, 29);

    // Multi-batch FEFO spanning a batch with 0 packs + 3 loose units into next sealed batch (packSize=10)
    const splitBatches = [
      {
        id: 'b-open',
        productId: 'prod-2',
        batchNumber: 'BN-OPEN',
        expiryDate: new Date('2027-02-01'),
        costPrice: 100,
        sellPrice: 150,
        quantityRemaining: 0,
        looseUnitsRemaining: 3,
      },
      {
        id: 'b-sealed',
        productId: 'prod-2',
        batchNumber: 'BN-SEAL',
        expiryDate: new Date('2027-08-01'),
        costPrice: 100,
        sellPrice: 150,
        quantityRemaining: 2,
        looseUnitsRemaining: 0,
      },
    ];
    const prod2 = { id: 'prod-2', name: 'Panadol', unit: 'Box', attributes: { packSize: 10 } };
    const splitAlloc = await inv.selectBatchesForSale(
      'tenant-1',
      'prod-2',
      5,
      'store-1',
      false,
      undefined,
      prod2,
      splitBatches,
      'UNIT',
      10,
    );

    assert.equal(splitAlloc.allocations.length, 2);
    assert.deepEqual(
      splitAlloc.allocations.map((a) => ({
        batchId: a.batchId,
        packsToDeduct: a.quantityToDeduct,
        looseConsumed: a.looseUnitsDeducted,
        packsAfter: a.quantityRemainingAfter,
        looseAfter: a.looseUnitsRemainingAfter,
      })),
      [
        { batchId: 'b-open', packsToDeduct: 0, looseConsumed: 3, packsAfter: 0, looseAfter: 0 },
        { batchId: 'b-sealed', packsToDeduct: 1, looseConsumed: 2, packsAfter: 1, looseAfter: 8 },
      ],
    );
  });

  test('4. SalesService createSale + createReturn + voidSale preserve exact packs & loose remainder end-to-end', async () => {
    const dbBatch = {
      id: 'batch-1',
      tenantId: 'tenant-1',
      storeId: 'store-1',
      productId: 'prod-1',
      batchNumber: 'AUG-01',
      expiryDate: new Date('2028-01-01'),
      costPrice: 400,
      sellPrice: 560,
      quantityRemaining: 124,
      looseUnitsRemaining: 0,
    };
    const dbProduct = {
      id: 'prod-1',
      tenantId: 'tenant-1',
      name: 'Augmentin 625mg',
      unit: 'Pack',
      taxCode: null,
      isControlledSubstance: false,
      attributes: { packSize: 30 },
    };

    let createdSaleItems = [];
    let currentSaleStatus = 'COMPLETED';

    const mockTx = {
      $queryRawUnsafe: async () => [],
      store: {
        findFirst: async () => ({ id: 'store-1', name: 'Main Store', isActive: true }),
      },
      product: {
        findMany: async () => [dbProduct],
      },
      taxRate: {
        findMany: async () => [],
      },
      customer: {
        findFirst: async () => null,
        updateMany: async () => ({ count: 1 }),
      },
      batch: {
        findMany: async () => [{ ...dbBatch }],
        findFirst: async () => ({ ...dbBatch }),
        updateMany: async ({ where, data }) => {
          if (where.id !== dbBatch.id) return { count: 0 };
          if (
            where.looseUnitsRemaining !== undefined &&
            where.looseUnitsRemaining !== dbBatch.looseUnitsRemaining
          ) {
            return { count: 0 };
          }
          if (where.quantityRemaining !== undefined) {
            if (typeof where.quantityRemaining === 'number') {
              if (where.quantityRemaining !== dbBatch.quantityRemaining) return { count: 0 };
            } else if (
              where.quantityRemaining.gte !== undefined &&
              dbBatch.quantityRemaining < where.quantityRemaining.gte
            ) {
              return { count: 0 };
            }
          }
          if (typeof data.quantityRemaining === 'number') {
            dbBatch.quantityRemaining = data.quantityRemaining;
          } else if (data.quantityRemaining?.increment !== undefined) {
            dbBatch.quantityRemaining += data.quantityRemaining.increment;
          } else if (data.quantityRemaining?.decrement !== undefined) {
            dbBatch.quantityRemaining -= data.quantityRemaining.decrement;
          }
          if (typeof data.looseUnitsRemaining === 'number') {
            dbBatch.looseUnitsRemaining = data.looseUnitsRemaining;
          }
          return { count: 1 };
        },
      },
      sale: {
        create: async ({ data }) => {
          createdSaleItems = data.saleItems.create.map((si, idx) => ({
            id: `si-${idx + 1}`,
            ...si,
            product: { id: dbProduct.id, name: dbProduct.name, unit: dbProduct.unit, barcode: null, genericName: null, attributes: dbProduct.attributes },
            batch: { id: dbBatch.id, batchNumber: dbBatch.batchNumber, expiryDate: dbBatch.expiryDate },
            returnItems: [],
          }));
          return {
            id: 'sale-1',
            receiptNumber: 'REC-001',
            totalAmount: data.totalAmount,
            discountAmount: data.discountAmount,
            taxAmount: data.taxAmount,
            status: 'COMPLETED',
            doctorName: 'Self',
            createdAt: new Date(),
            customer: null,
            store: { id: 'store-1', name: 'Main Store' },
            user: { id: 'user-1', name: 'Pharmacist', email: 'p@dispenco.com' },
            saleItems: createdSaleItems,
          };
        },
        findFirst: async () => ({
          id: 'sale-1',
          tenantId: 'tenant-1',
          storeId: 'store-1',
          receiptNumber: 'REC-001',
          status: currentSaleStatus,
          totalAmount: 578.67,
          discountAmount: 0,
          taxAmount: 0,
          returns: [],
          payments: [],
          saleItems: createdSaleItems,
          customer: null,
        }),
        updateMany: async ({ data }) => {
          currentSaleStatus = data.status;
          return { count: 1 };
        },
      },
      return: {
        create: async ({ data }) => ({
          id: 'ret-1',
          returnNumber: 'RET-001',
          refundMethod: data.refundMethod,
          returnItems: [],
          sale: { id: 'sale-1', receiptNumber: 'REC-001', storeId: 'store-1' },
          processedByUser: { id: 'user-1', name: 'Pharmacist', email: 'p@dispenco.com' },
        }),
      },
      payment: {
        findFirst: async () => null,
        create: async () => ({ id: 'pay-1' }),
      },
      auditLog: {
        create: async () => ({ id: 'log-1' }),
      },
    };

    const mockPrisma = {
      store: { findFirst: async () => ({ id: 'store-1', name: 'Main Store', isActive: true }) },
      nextSequence: async () => ({ seq: 1, formatted: 'SEQ-001' }),
      $transaction: async (cb) => cb(mockTx),
    };

    const realInv = new InventoryService(mockPrisma, { wrap: async (_k, _t, fn) => fn(), invalidateStoreInventory: async () => {} }, {});
    const sales = new SalesService(
      mockPrisma,
      realInv,
      { sendMessage: async () => true },
      {
        get: async () => null,
        set: async () => undefined,
        del: async () => undefined,
        invalidateStoreInventory: async () => undefined,
      },
    );

    // A) Sell 1 Pack + 1 Unit
    await sales.createSale('tenant-1', 'user-1', {
      storeId: 'store-1',
      paymentMethod: 'CASH',
      items: [
        { productId: 'prod-1', quantity: 1, unitType: 'PACK', unitPrice: 560 },
        { productId: 'prod-1', quantity: 1, unitType: 'UNIT', unitPrice: 18.67 },
      ],
    });

    assert.equal(dbBatch.quantityRemaining, 122);
    assert.equal(dbBatch.looseUnitsRemaining, 29);
    assert.equal(createdSaleItems[0].stockDeducted, 1);
    assert.equal(createdSaleItems[0].looseUnitsDeducted, 0);
    assert.equal(createdSaleItems[1].stockDeducted, 1);
    assert.equal(createdSaleItems[1].looseUnitsDeducted, 1);

    // B) Void the sale -> must restore back to exact 124 Packs, 0 Loose
    await sales.voidSale('tenant-1', 'user-1', 'sale-1', 'Cashier test');
    assert.equal(dbBatch.quantityRemaining, 124);
    assert.equal(dbBatch.looseUnitsRemaining, 0);

    // C) Sell 1 Pack + 1 Unit again, then return the 1 Unit -> must roll back to 123 Packs, 0 Loose
    currentSaleStatus = 'COMPLETED';
    await sales.createSale('tenant-1', 'user-1', {
      storeId: 'store-1',
      paymentMethod: 'CASH',
      items: [
        { productId: 'prod-1', quantity: 1, unitType: 'PACK', unitPrice: 560 },
        { productId: 'prod-1', quantity: 1, unitType: 'UNIT', unitPrice: 18.67 },
      ],
    });
    assert.equal(dbBatch.quantityRemaining, 122);
    assert.equal(dbBatch.looseUnitsRemaining, 29);

    await sales.createReturn('tenant-1', 'user-1', {
      saleId: 'sale-1',
      reason: 'Customer returned loose tablet',
      items: [{ saleItemId: 'si-2', quantity: 1 }],
    });
    assert.equal(dbBatch.quantityRemaining, 123);
    assert.equal(dbBatch.looseUnitsRemaining, 0);
  });

  test('8. createReturn reconciles multi-item cent rounding to Sale.totalAmount and enforces DB clientReturnId idempotency', async () => {
    const returnsStore = [];
    let batchRestoreCount = 0;

    const saleRecord = {
      id: 'sale-2',
      tenantId: 'tenant-1',
      storeId: 'store-1',
      receiptNumber: 'REC-002',
      status: 'COMPLETED',
      totalAmount: 10.01,
      discountAmount: 0,
      taxAmount: 0,
      customerId: null,
      customer: null,
      saleItems: [
        {
          id: 'si-a',
          batchId: 'b-a',
          quantity: 1,
          unitPrice: 5.005,
          discount: 0,
          taxApplied: 0,
          stockDeducted: 1,
          looseUnitsDeducted: 0,
          product: { id: 'p-1', name: 'Med A', attributes: { packSize: 1 } },
          batch: { id: 'b-a', batchNumber: 'BA' },
          returnItems: [],
        },
        {
          id: 'si-b',
          batchId: 'b-b',
          quantity: 1,
          unitPrice: 5.005,
          discount: 0,
          taxApplied: 0,
          stockDeducted: 1,
          looseUnitsDeducted: 0,
          product: { id: 'p-1', name: 'Med A', attributes: { packSize: 1 } },
          batch: { id: 'b-b', batchNumber: 'BB' },
          returnItems: [],
        },
      ],
    };

    const mockTx = {
      sale: { findFirst: async () => saleRecord },
      return: {
        findFirst: async ({ where }) =>
          returnsStore.find(
            (r) => r.tenantId === where.tenantId && r.clientReturnId === where.clientReturnId,
          ) || null,
        create: async ({ data }) => {
          const rec = {
            id: `ret-${returnsStore.length + 1}`,
            tenantId: data.tenantId,
            clientReturnId: data.clientReturnId,
            returnNumber: data.returnNumber,
            refundAmount: Number(data.refundAmount),
            refundMethod: data.refundMethod,
            returnItems: data.returnItems.create,
            sale: { id: saleRecord.id, receiptNumber: saleRecord.receiptNumber, storeId: saleRecord.storeId },
            processedByUser: { id: 'user-1', name: 'Pharmacist', email: 'p@dispenco.com' },
          };
          returnsStore.push(rec);
          return rec;
        },
      },
      batch: {
        updateMany: async () => {
          batchRestoreCount += 1;
          return { count: 1 };
        },
      },
      auditLog: { create: async () => ({ id: 'log-1' }) },
    };

    const mockPrisma = {
      nextSequence: async () => ({ seq: returnsStore.length + 1, formatted: `RET-${returnsStore.length + 1}` }),
      $transaction: async (cb) => cb(mockTx),
    };

    const sales = new SalesService(
      mockPrisma,
      {},
      { sendMessage: async () => true },
      {
        get: async () => null,
        set: async () => undefined,
        del: async () => undefined,
        invalidateStoreInventory: async () => undefined,
      },
    );

    const first = await sales.createReturn('tenant-1', 'user-1', {
      saleId: 'sale-2',
      clientReturnId: 'ret-key-1',
      reason: 'Full return of split FEFO lines',
      items: [
        { saleItemId: 'si-a', quantity: 1 },
        { saleItemId: 'si-b', quantity: 1 },
      ],
    });

    assert.equal(first.refundAmount, 10.01);
    assert.equal(batchRestoreCount, 2);

    // Replay same clientReturnId without Redis cache hit -> hits DB findFirst and avoids double restore
    const replay = await sales.createReturn('tenant-1', 'user-1', {
      saleId: 'sale-2',
      clientReturnId: 'ret-key-1',
      reason: 'Full return of split FEFO lines',
      items: [
        { saleItemId: 'si-a', quantity: 1 },
        { saleItemId: 'si-b', quantity: 1 },
      ],
    });

    assert.equal(replay.id, first.id);
    assert.equal(returnsStore.length, 1);
    assert.equal(batchRestoreCount, 2);
  });

  test('9. getPackSizeFromAttributes falls back to 1 on legacy attributes while assertValidPackSizeInput rejects bad writes', () => {
    assert.equal(getPackSizeFromAttributes(undefined), 1);
    assert.equal(getPackSizeFromAttributes({ packSize: '20 Tablets' }), 1);
    assert.equal(getPackSizeFromAttributes({ packSize: 20 }), 20);
    assert.equal(getPackSizeFromAttributes({ packSize: '10' }), 10);

    assert.doesNotThrow(() => assertValidPackSizeInput({}));
    assert.doesNotThrow(() => assertValidPackSizeInput({ packSize: 20 }));
    assert.throws(() => assertValidPackSizeInput({ packSize: '20 Tablets' }));
    assert.throws(() => assertValidPackSizeInput({ packSize: 0 }));
    assert.throws(() => assertValidPackSizeInput({ packSize: 100001 }));
  });
});
