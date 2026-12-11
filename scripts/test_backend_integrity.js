// Luôn chạy test trên SQLite cục bộ, tuyệt đối không chạm Turso Cloud
process.env.DB_MODE = 'local';

import assert from 'node:assert/strict';
import { verifyOrdersIntegrity } from '../server/storage/repos/integrityVerifier.js';
import { matchSellOrder, computePortfolio } from '../server/services/matchingService.js';

const {
  addBuyOrder,
  executeSellOrder,
  updateBuyOrder,
  updateSellOrder,
  deleteSellOrder,
  deleteBuyOrder,
  getBuyOrders,
  getSellOrders,
  verifyUserDataIntegrity,
  clearUserData,
} = await import('../server/storage/sqliteStore.js');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`✅ PASS: ${name}`);
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

await test('1. verifyOrdersIntegrity xác nhận sổ lệnh hợp lệ không có lỗi', async () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 200, price: 100_000, totalCost: 20_000_000, remainingQty: 100, date: '2026-01-01' },
  ];
  const sells = [
    { id: 's1', symbol: 'FPT', quantity: 100, price: 120_000, totalCost: 10_000_000, date: '2026-02-01', matchedLots: [{ buyOrderId: 'b1', quantityUsed: 100 }] },
  ];
  const report = verifyOrdersIntegrity(buys, sells);
  assert.equal(report.ok, true);
  assert.equal(report.errorCount, 0);
  assert.equal(report.warningCount, 0);
});

await test('2. verifyOrdersIntegrity phát hiện lệch remainingQty, lô mồ côi & tràn giá vốn', async () => {
  const buys = [
    { id: 'b1', symbol: 'HPG', quantity: 100, price: 25_000, totalCost: 2_500_000, remainingQty: 80, date: '2026-01-01' },
  ];
  const sells = [
    { id: 's1', symbol: 'HPG', quantity: 50, price: 30_000, totalCost: 3_000_000, date: '2026-02-01', matchedLots: [{ buyOrderId: 'missing-id', quantityUsed: 50 }] },
  ];
  const report = verifyOrdersIntegrity(buys, sells);
  assert.equal(report.ok, false);
  const codes = report.issues.map(i => i.code);
  assert.ok(codes.includes('QTY_MISMATCH'));
  assert.ok(codes.includes('ORPHAN_MATCHED_LOT'));
  assert.ok(codes.includes('COST_BASIS_OVERFLOW'));
});

await test('3. Vòng đời SQLite đầy đủ: Mua -> Bán (average) -> Sửa -> Xóa -> Kiểm tra toàn vẹn', async () => {
  const testUser = `test_refactor_${Date.now()}`;
  try {
    await addBuyOrder({
      id: `${testUser}_b1`,
      symbol: 'VPB',
      quantity: 100,
      price: 13_100,
      feePct: 0,
      fee: 0,
      totalCost: 1_310_000,
      costPerShare: 13_100,
      remainingQty: 100,
      date: '2026-01-05',
      note: 'Lot 1',
      tags: ['Tích sản'],
    }, testUser);

    await addBuyOrder({
      id: `${testUser}_b2`,
      symbol: 'VPB',
      quantity: 100,
      price: 12_750,
      feePct: 0,
      fee: 0,
      totalCost: 1_275_000,
      costPerShare: 12_750,
      remainingQty: 100,
      date: '2026-01-10',
      note: 'Lot 2',
      tags: ['Tích sản'],
    }, testUser);

    let buys = await getBuyOrders(testUser);
    let sells = await getSellOrders(testUser);
    const matched = matchSellOrder('VPB', 100, 14_000, buys, 0, 'average', 0.1, sells);
    assert.equal(matched.totalCost, 1_292_500);
    assert.equal(matched.feePct, 0);

    await executeSellOrder({
      id: `${testUser}_s1`,
      symbol: 'VPB',
      quantity: 100,
      price: 14_000,
      ...matched,
      date: '2026-01-15',
      note: 'Chốt 1/2',
      tags: ['Tích sản'],
    }, matched.matchedLots, testUser);

    // Kiểm tra giá vốn TB sau bán & tính toàn vẹn DB
    buys = await getBuyOrders(testUser);
    sells = await getSellOrders(testUser);
    const port = computePortfolio(buys, sells)[0];
    assert.equal(port.totalQty, 100);
    assert.equal(port.avgCost, 12_925);

    const integrity1 = await verifyUserDataIntegrity(testUser);
    assert.equal(integrity1.ok, true);
    assert.equal(integrity1.errorCount, 0);

    // Sửa ghi chú lệnh mua & giá lệnh bán
    await updateBuyOrder(`${testUser}_b2`, { note: 'Lot 2 updated' }, testUser);
    const updatedSell = await updateSellOrder(`${testUser}_s1`, { price: 14_500, feePct: 0, taxPct: 0.1 }, testUser);
    assert.equal(updatedSell.price, 14_500);

    // Xóa lệnh bán -> hoàn trả remainingQty đầy đủ về 200 cp
    await deleteSellOrder(`${testUser}_s1`, testUser);
    buys = await getBuyOrders(testUser);
    const totalRem = buys.reduce((s, b) => s + b.remainingQty, 0);
    assert.equal(totalRem, 200);

    const integrity2 = await verifyUserDataIntegrity(testUser);
    assert.equal(integrity2.ok, true);

    await deleteBuyOrder(`${testUser}_b1`, testUser);
    await deleteBuyOrder(`${testUser}_b2`, testUser);
  } finally {
    await clearUserData(testUser);
  }
});

if (!process.exitCode) {
  console.log(`\n🎉 All ${passed} backend integrity & lifecycle tests passed!`);
}
