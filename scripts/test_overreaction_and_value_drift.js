import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  scanOverreactionOpportunities,
  buildPriceVsFairValueDrift,
} from '../src/utils/overreactionAndValueDrift.js';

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

test('1. scanOverreactionOpportunities phân biệt chuẩn Bán Tháo Quá Đà vs Giảm Có Lý Do (LN âm)', () => {
  const stocks = [
    { symbol: 'GOOD', drawdownFrom52wHighPct: -26, earningsGrowthYoYPct: 22, roe: 19, marginOfSafety: 28 },
    { symbol: 'TRAP', drawdownFrom52wHighPct: -32, earningsGrowthYoYPct: -18, roe: 6, marginOfSafety: 15 },
    { symbol: 'FLAT', drawdownFrom52wHighPct: -4, earningsGrowthYoYPct: 12, roe: 15, marginOfSafety: 10 },
  ];

  const res = scanOverreactionOpportunities(stocks, {
    minDrawdownPct: 15,
    requirePositiveEarnings: true,
  });

  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].symbol, 'GOOD');
  assert.equal(res.items[0].signal.code, 'HIGH_OVERREACTION');
  assert.ok(res.items[0].overreactionScore >= 75);
  assert.equal(res.stats.highOverreactionCount, 1);
  assert.equal(res.stats.fundamentalDragCount, 1);
});

test('2. buildPriceVsFairValueDrift dựng chuẩn chuỗi nhiều năm trên dữ liệu kiểm toán thật FPT.json', () => {
  const fpt = JSON.parse(fs.readFileSync(path.resolve('data/financials/FPT.json'), 'utf8'));
  const res = buildPriceVsFairValueDrift({
    financials: fpt,
    historicalBands: fpt.valuationMultiples?.historicalBands,
    currentPrice: 57100,
    consensusFairValue: fpt.valuationMultiples?.consensusFairValue,
  });

  assert.equal(res.hasData, true);
  assert.equal(res.series.length, 5); // 2022, 2023, 2024, 2025 + Hiện tại
  assert.equal(res.series[res.series.length - 1].label, 'Hiện tại');
  assert.ok(res.fairValueCagrPct > 0);
  assert.ok(res.diagnosis.label);
});

test('3. buildPriceVsFairValueDrift chẩn đoán chính xác COMPOUNDER_DISCOUNT vs MULTIPLE_OVERHEAT', () => {
  const compounder = {
    yearly: [
      { year: '2022', eps: 2000, bvps: 10000, pe: 12, pb: 2.0 },
      { year: '2023', eps: 2500, bvps: 12000, pe: 11, pb: 1.9 },
      { year: '2024', eps: 3200, bvps: 14500, pe: 10, pb: 1.8 },
    ],
  };
  const resCheap = buildPriceVsFairValueDrift({
    financials: compounder,
    currentPrice: 28000,
    consensusFairValue: 40000, // MoS +30%, FV CAGR > 20%/năm
  });
  assert.equal(resCheap.diagnosis.code, 'COMPOUNDER_DISCOUNT');

  const resHot = buildPriceVsFairValueDrift({
    financials: compounder,
    currentPrice: 52000,
    consensusFairValue: 40000, // Giá cao hơn FV 30%
  });
  assert.equal(resHot.diagnosis.code, 'MULTIPLE_OVERHEAT');
});

console.log(`\n🎉 Hoàn thành test Overreaction Scanner & Price vs Fair Value Drift: ${passed} test cases PASS.`);
