import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { analyzeEarningsDelta } from '../src/utils/earningsDeltaAnalyzer.js';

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

test('1. Phân tích YoY trên dữ liệu kiểm toán thật của FPT (phi ngân hàng)', () => {
  const fpt = JSON.parse(fs.readFileSync(path.resolve('data/financials/FPT.json'), 'utf8'));
  const res = analyzeEarningsDelta(fpt, { compareMode: 'yoy' });
  assert.equal(res.hasData, true);
  assert.equal(res.compareMode, 'yoy');
  assert.equal(res.currentPeriod, '2026-Q2');
  assert.equal(res.baselinePeriod, '2025-Q2');
  assert.equal(res.kpis.margin.type, 'gross');
  assert.ok(res.topMovers.length > 0);
  assert.ok(res.verdict.label);
});

test('2. Phân tích YoY trên dữ liệu thật của ACB (ngân hàng — tự động dùng Biên Lãi Ròng & an toàn khi kỳ trước thiếu DT)', () => {
  const acb = JSON.parse(fs.readFileSync(path.resolve('data/financials/ACB.json'), 'utf8'));
  const resQ3 = analyzeEarningsDelta(acb, { compareMode: 'yoy' });
  assert.equal(resQ3.hasData, true);
  assert.equal(resQ3.currentPeriod, '2026-Q3');
  assert.equal(resQ3.baselinePeriod, '2025-Q3');
  assert.equal(resQ3.kpis.margin.type, 'net');
  assert.equal(resQ3.kpis.margin.currVal, 46.9);
  assert.equal(resQ3.kpis.margin.bps, null); // 2025-Q3 có revenue = 0 -> không chia 0 / không bịa số

  const resQ2 = analyzeEarningsDelta(acb, { compareMode: 'yoy', targetPeriod: '2026-Q2' });
  assert.equal(resQ2.hasData, true);
  assert.equal(resQ2.kpis.margin.type, 'net');
  assert.ok(resQ2.kpis.margin.bps !== null);
});

test('3. Tự động phát hiện các cờ phân kỳ bất thường (Phải thu, Biên gộp, Lãi vay, CFO âm)', () => {
  const mockFinancials = {
    quarterly: [
      {
        period: '2025-Q3',
        revenue: 1000,
        grossProfit: 300,
        netIncomeParent: 150,
        accountsReceivable: 200,
        inventory: 100,
        interestExpense: 40,
        totalDebt: 500,
        cfo: 120,
      },
      {
        period: '2026-Q3',
        revenue: 1080,          // +8%
        grossProfit: 270,       // biên gộp 30% -> 25% (-500 bps)
        netIncomeParent: 120,   // -20% (lệch pha DT tăng / LN giảm)
        accountsReceivable: 320,// +60% (tăng nhanh hơn DT +8% -> AR_DIVERGENCE)
        inventory: 160,         // +60% (INVENTORY_BUILDUP)
        interestExpense: 65,    // +62.5% (INTEREST_SPIKE)
        totalDebt: 700,         // +40% (DEBT_SURGE)
        cfo: -80,               // LN dương nhưng CFO âm (NEGATIVE_CFO_POSITIVE_NI)
      },
    ],
  };

  const res = analyzeEarningsDelta(mockFinancials, { compareMode: 'yoy' });
  assert.equal(res.hasData, true);
  assert.equal(res.kpis.margin.bps, -500);
  const ids = res.anomalies.map(a => a.id);
  assert.ok(ids.includes('GROSS_MARGIN_COMPRESSION'));
  assert.ok(ids.includes('PROFITLESS_GROWTH'));
  assert.ok(ids.includes('AR_DIVERGENCE'));
  assert.ok(ids.includes('INVENTORY_BUILDUP'));
  assert.ok(ids.includes('INTEREST_SPIKE'));
  assert.ok(ids.includes('DEBT_SURGE'));
  assert.ok(ids.includes('NEGATIVE_CFO_POSITIVE_NI'));
  assert.equal(res.verdict.code, 'ALERT');
});

test('4. Tự động fallback sang QoQ nếu chưa có quý cùng kỳ năm trước', () => {
  const mockFinancials = {
    quarterly: [
      { period: '2026-Q1', revenue: 500, grossProfit: 150, netIncomeParent: 60 },
      { period: '2026-Q2', revenue: 600, grossProfit: 210, netIncomeParent: 90 },
    ],
  };
  const res = analyzeEarningsDelta(mockFinancials, { compareMode: 'yoy' });
  assert.equal(res.hasData, true);
  assert.equal(res.compareMode, 'qoq');
  assert.equal(res.hasYoYForCurrent, false);
  assert.equal(res.currentPeriod, '2026-Q2');
  assert.equal(res.baselinePeriod, '2026-Q1');
  assert.equal(res.verdict.code, 'ACCELERATING');
  assert.ok(res.anomalies.some(a => a.id === 'OPERATING_LEVERAGE'));
  assert.ok(res.anomalies.some(a => a.id === 'GROSS_MARGIN_EXPANSION'));
});

console.log(`\n🎉 Hoàn thành test Earnings Delta Analyzer: ${passed} test cases PASS.`);
