import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  decomposeEarningsGrowth,
  computeBuffettOwnerEarnings,
} from '../src/utils/earningsQualityDecomposer.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`✅ PASS: ${name}`);
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('1. decomposeEarningsGrowth đạt đẳng thức cộng gộp chính xác 100% trên dữ liệu thật FPT.json', () => {
  const fpt = JSON.parse(fs.readFileSync(path.resolve('data/financials/FPT.json'), 'utf8'));
  const res = decomposeEarningsGrowth(fpt);
  assert.equal(res.hasData, true);
  assert.equal(res.currentYear, '2025');
  assert.equal(res.baselineYear, '2024');

  const sumComponents = res.components.reduce((s, c) => s + c.value, 0);
  // Đẳng thức: revScale + coreMargin + nonCore === deltaPBT (sai số làm tròn <= 0.3 tỷ)
  assert.ok(Math.abs(sumComponents - res.summary.deltaPBT) <= 0.3, `Sum=${sumComponents}, deltaPBT=${res.summary.deltaPBT}`);
  assert.ok(res.summary.coreShareOfPBT > 70);
});

test('2. decomposeEarningsGrowth phát hiện cờ ONE_OFF_DRIVEN khi lãi tăng chủ yếu nhờ phi cốt lõi', () => {
  const mock = {
    yearly: [
      { year: '2024', revenue: 1000, grossProfit: 300, sellingExpense: -100, adminExpense: -100, profitBeforeTax: 100, netIncomeParent: 80 },
      { year: '2025', revenue: 1020, grossProfit: 300, sellingExpense: -105, adminExpense: -105, profitBeforeTax: 180, netIncomeParent: 144 },
    ],
  };
  // CoreOp 2024 = 100, CoreOp 2025 = 90 (-10), nhưng PBT tăng +80 nhờ +90 phi cốt lõi!
  const res = decomposeEarningsGrowth(mock);
  assert.equal(res.hasData, true);
  assert.equal(res.summary.deltaPBT, 80);
  assert.equal(res.verdict.code, 'ONE_OFF_DRIVEN');
});

test('3. computeBuffettOwnerEarnings phân tách chuẩn CapEx Duy trì vs Mở rộng trên dữ liệu thật HPG.json', () => {
  const hpg = JSON.parse(fs.readFileSync(path.resolve('data/financials/HPG.json'), 'utf8'));
  const res = computeBuffettOwnerEarnings(hpg, { marketCapBn: 170000 });
  assert.equal(res.hasData, true);
  assert.ok(res.yearsCount >= 5);
  // HPG đang xây Dung Quất 2 -> Growth CapEx 2025 rất lớn (> 15,000 tỷ)
  assert.ok(res.latest.growthCapex > 15000);
  // Maintenance Owner Earnings phải cao hơn Strict Owner Earnings đúng bằng Growth CapEx
  assert.ok(
    Math.abs((res.latest.maintenanceOwnerEarnings - res.latest.strictOwnerEarnings) - res.latest.growthCapex) <= 0.2
  );
  assert.equal(res.profile.code, 'HEAVY_GROWTH_CAPEX');
  assert.ok(res.valuation.maintYieldPct !== null);
});

test('4. computeBuffettOwnerEarnings tính chính xác công thức Buffett 1986 trên FPT.json', () => {
  const fpt = JSON.parse(fs.readFileSync(path.resolve('data/financials/FPT.json'), 'utf8'));
  const res = computeBuffettOwnerEarnings(fpt, { marketCapBn: 150000 });
  assert.equal(res.hasData, true);
  const y2025 = res.latest;
  // 2025: NI=9376, Dep=2914, CapEx=5098, dWC=(14402+2194)-(11382+1857)=3357
  assert.equal(y2025.netIncome, 9376);
  assert.equal(y2025.depreciation, 2914);
  assert.equal(y2025.capex, 5098);
  assert.equal(y2025.deltaWorkingCapital, 3357);
  assert.equal(y2025.strictOwnerEarnings, 9376 + 2914 - 5098 - 3357);
});

console.log(`\n🎉 Hoàn thành test Core Decomposer & Buffett Owner Earnings: ${passed} test cases PASS.`);
