// Luôn chạy test trên SQLite cục bộ, tuyệt đối không chạm Turso Cloud
process.env.DB_MODE = 'local';

import assert from 'node:assert/strict';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { DATA_DIR } from '../server/config/constants.js';
import {
  computeEligibleQtyOnDate,
  parseRatioString,
  simulateCorporateAction,
  detectCorporateActionSuggestions,
} from '../server/services/corporateActionsService.js';
import { computePortfolio, matchSellOrder } from '../server/services/matchingService.js';

const {
  addBuyOrder,
  executeSellOrder,
  getBuyOrders,
  getSellOrders,
  getDividends,
  getCorporateActions,
  applyCorporateAction,
  deleteCorporateAction,
  getCashBalance,
  updateCashBalance,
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

await test('1. parseRatioString bóc tách chính xác các định dạng tỷ lệ VN (10:1, 15%, 0.1, nội dung)', async () => {
  assert.deepEqual(parseRatioString('10:1'), { ratioBase: 10, ratioReceive: 1 });
  assert.deepEqual(parseRatioString('100:15'), { ratioBase: 100, ratioReceive: 15 });
  assert.deepEqual(parseRatioString('15%'), { ratioBase: 100, ratioReceive: 15 });
  assert.deepEqual(parseRatioString('0.1'), { ratioBase: 100, ratioReceive: 10 });
  assert.deepEqual(parseRatioString('—', 'Cổ phiếu thưởng tỉ lệ 20.0%'), { ratioBase: 100, ratioReceive: 20 });
});

await test('2. computeEligibleQtyOnDate chỉ tính cổ phiếu mua TRƯỚC ngày GDKHQ', async () => {
  const buys = [
    { symbol: 'FPT', quantity: 1000, date: '2026-01-10' },
    { symbol: 'FPT', quantity: 500, date: '2026-06-15' }, // đúng ngày GDKHQ -> KHÔNG hưởng quyền
    { symbol: 'FPT', quantity: 300, date: '2026-06-20' }, // sau ngày GDKHQ -> KHÔNG hưởng quyền
  ];
  const sells = [
    { symbol: 'FPT', quantity: 200, date: '2026-03-01' }, // bán trước GDKHQ -> bị trừ
    { symbol: 'FPT', quantity: 100, date: '2026-06-15' }, // bán đúng ngày GDKHQ -> vẫn hưởng quyền
  ];
  const eligible = computeEligibleQtyOnDate('FPT', '2026-06-15', buys, sells);
  assert.equal(eligible, 800);
});

await test('3. simulateCorporateAction tính chuẩn VSD: Cổ tức CP + phần lẻ + tiền mua lại CP lẻ', async () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 105, remainingQty: 105, price: 100_000, costPerShare: 100_000, totalCost: 10_500_000, date: '2026-01-10' },
  ];
  const sim = simulateCorporateAction({
    symbol: 'FPT',
    actionType: 'STOCK_DIVIDEND',
    exDate: '2026-06-15',
    ratioBase: 100,
    ratioReceive: 15,
    oddLotCashPrice: 10_000,
  }, buys, []);

  // 105 * 15% = 15.75 -> 15 CP mới + 0.75 CP lẻ -> 7,500đ tiền mua lại phần lẻ
  assert.equal(sim.eligibleQty, 105);
  assert.equal(sim.newShares, 15);
  assert.equal(sim.fractionalShares, 0.75);
  assert.equal(sim.oddLotCash, 7_500);
  assert.equal(sim.netCashImpact, 7_500);
  assert.equal(sim.before.qty, 105);
  assert.equal(sim.after.qty, 120);
  assert.equal(sim.after.avgCost, 87_500); // 10,500,000 / 120 = 87,500
});

await test('4. simulateCorporateAction tính chuẩn Quyền Mua Ưu Đãi & Chia Tách CP', async () => {
  const buys = [
    { id: 'b1', symbol: 'HPG', quantity: 1000, remainingQty: 1000, price: 30_000, costPerShare: 30_000, totalCost: 30_000_000, date: '2026-01-10' },
  ];

  // Quyền mua 5:1 giá 10,000đ -> 200 CP mới, chi 2,000,000đ -> tổng vốn 32,000,000 / 1,200 = 26,667đ
  const rights = simulateCorporateAction({
    symbol: 'HPG',
    actionType: 'RIGHTS_ISSUE',
    exDate: '2026-05-01',
    ratioBase: 5,
    ratioReceive: 1,
    issuePrice: 10_000,
  }, buys, []);
  assert.equal(rights.newShares, 200);
  assert.equal(rights.netCashImpact, -2_000_000);
  assert.equal(rights.after.qty, 1200);
  assert.equal(rights.after.totalCost, 32_000_000);
  assert.equal(rights.after.avgCost, 26_667);

  // Chia tách 2:1 -> thêm 1000 CP giá 0đ -> 2000 CP giá vốn 15,000đ
  const split = simulateCorporateAction({
    symbol: 'HPG',
    actionType: 'SPLIT',
    exDate: '2026-05-01',
    ratioBase: 1,
    ratioReceive: 2,
  }, buys, []);
  assert.equal(split.newShares, 1000);
  assert.equal(split.after.qty, 2000);
  assert.equal(split.after.avgCost, 15_000);
});

await test('5. Vòng đời SQLite nguyên tử: Áp dụng Cổ tức CP & Quyền mua -> Kiểm tra toàn vẹn -> Hoàn tác -> Chặn hoàn tác nếu đã bán', async () => {
  const testUser = `test_ca_${Date.now()}`;
  try {
    await updateCashBalance(50_000_000, testUser);

    await addBuyOrder({
      id: `${testUser}_b1`,
      symbol: 'ACB',
      quantity: 1000,
      price: 25_000,
      feePct: 0,
      fee: 0,
      totalCost: 25_000_000,
      costPerShare: 25_000,
      remainingQty: 1000,
      date: '2026-01-10',
      note: 'Mua gốc',
      tags: [],
    }, testUser);

    // Cash còn 25,000,000đ
    assert.equal(await getCashBalance(testUser), 25_000_000);

    // 5a. Áp dụng Quyền Mua 5:1 giá 10,000đ (+200 CP, -2,000,000đ tiền mặt)
    const caId1 = uuidv4();
    const buyId1 = uuidv4();
    await applyCorporateAction(
      {
        id: caId1,
        symbol: 'ACB',
        actionType: 'RIGHTS_ISSUE',
        exDate: '2026-04-01',
        eligibleQty: 1000,
        ratioBase: 5,
        ratioReceive: 1,
        newShares: 200,
        issuePrice: 10_000,
        grossAmount: 2_000_000,
        netCashImpact: -2_000_000,
        linkedBuyOrderId: buyId1,
        linkedDividendId: '',
        note: 'Test quyền mua',
        createdAt: '2026-04-01',
      },
      {
        buyOrder: {
          id: buyId1,
          symbol: 'ACB',
          quantity: 200,
          price: 10_000,
          feePct: 0,
          fee: 0,
          totalCost: 2_000_000,
          costPerShare: 10_000,
          remainingQty: 200,
          date: '2026-04-01',
          note: 'Quyền mua',
          tags: ['Sự kiện quyền', 'Quyền mua'],
        },
      },
      testUser
    );

    assert.equal(await getCashBalance(testUser), 23_000_000);
    let buys = await getBuyOrders(testUser);
    let sells = await getSellOrders(testUser);
    let port = computePortfolio(buys, sells)[0];
    assert.equal(port.totalQty, 1200);
    assert.equal(port.totalCost, 27_000_000);
    assert.equal(port.avgCost, 22_500);

    const integrity1 = await verifyUserDataIntegrity(testUser);
    assert.equal(integrity1.ok, true);

    // 5b. Hoàn tác quyền mua -> phải xóa buyOrder và hoàn lại 2,000,000đ tiền mặt
    await deleteCorporateAction(caId1, testUser);
    assert.equal(await getCashBalance(testUser), 25_000_000);
    assert.equal((await getCorporateActions(testUser)).length, 0);
    buys = await getBuyOrders(testUser);
    assert.equal(buys.length, 1);

    // 5c. Áp dụng Cổ tức CP 10% (+100 CP 0đ) -> Bán lô 0đ -> Kiểm tra CHẶN hoàn tác
    const caId2 = uuidv4();
    const buyId2 = uuidv4();
    const divId2 = uuidv4();
    await applyCorporateAction(
      {
        id: caId2,
        symbol: 'ACB',
        actionType: 'STOCK_DIVIDEND',
        exDate: '2026-05-01',
        eligibleQty: 1000,
        ratioBase: 10,
        ratioReceive: 1,
        newShares: 100,
        netCashImpact: 0,
        linkedBuyOrderId: buyId2,
        linkedDividendId: divId2,
        note: 'Test cổ tức CP',
        createdAt: '2026-05-01',
      },
      {
        buyOrder: {
          id: buyId2,
          symbol: 'ACB',
          quantity: 100,
          price: 0,
          feePct: 0,
          fee: 0,
          totalCost: 0,
          costPerShare: 0,
          remainingQty: 100,
          date: '2026-05-01',
          note: 'Cổ tức CP',
          tags: ['Sự kiện quyền', 'Cổ tức CP'],
        },
        dividend: {
          id: divId2,
          type: 'STOCK',
          symbol: 'ACB',
          date: '2026-05-01',
          quantity: 100,
          createdAt: '2026-05-01',
        },
      },
      testUser
    );

    assert.equal((await getDividends(testUser)).length, 1);
    buys = await getBuyOrders(testUser);
    const matched = matchSellOrder('ACB', 50, 26_000, buys, 0, 'lowest', 0.1, []);
    await executeSellOrder({
      id: `${testUser}_s1`,
      symbol: 'ACB',
      quantity: 50,
      price: 26_000,
      ...matched,
      date: '2026-06-01',
      note: 'Bán thử lô 0đ',
      tags: [],
    }, matched.matchedLots, testUser);

    await assert.rejects(
      () => deleteCorporateAction(caId2, testUser),
      /đã được sử dụng trong giao dịch bán/
    );
  } finally {
    await clearUserData(testUser);
  }
});

await test('6. detectCorporateActionSuggestions tự động phát hiện sự kiện quyền từ data/financials/FPT.json', async () => {
  const buys = [
    { symbol: 'FPT', quantity: 1000, date: '2025-01-01' },
  ];
  const suggestions = detectCorporateActionSuggestions(
    buys,
    [],
    [],
    [],
    path.join(DATA_DIR, 'financials')
  );
  assert.ok(Array.isArray(suggestions));
  // FPT.json có sự kiện 2026-09-16 "Phát hành cổ phiếu - Cổ phiếu thưởng tỉ lệ 10.0%"
  const fptBonus = suggestions.find(s => s.symbol === 'FPT' && s.actionType === 'STOCK_DIVIDEND');
  assert.ok(fptBonus, 'Phải phát hiện sự kiện cổ phiếu thưởng của FPT');
  assert.equal(fptBonus.eligibleQty, 1000);
  assert.equal(fptBonus.ratioReceive, 10);
});

console.log(`\n🎉 Hoàn thành test Corporate Actions: ${passed} test cases PASS.`);
