import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  computeEmpiricalPercentile,
  classifyPercentileZone,
  computeSelfValuationPercentile,
} from '../src/utils/selfValuationPercentile.js';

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

test('1. computeEmpiricalPercentile tính chính xác phân vị 0–100%, Z-Score và hồi quy P50', () => {
  // Lịch sử [10, 12, 14, 16, 18] -> Trung vị = 14
  const mid = computeEmpiricalPercentile(14, [10, 12, 14, 16, 18]);
  assert.equal(mid.percentile, 50);
  assert.equal(mid.cheaperThanPct, 50);
  assert.equal(mid.zScore, 0);
  assert.equal(mid.reversionToMedianPct, 0);

  // Giá trị ở đáy thấp hơn min (8 < 10) -> phân vị rất thấp (< 20%) & hồi quy dương
  const low = computeEmpiricalPercentile(8, [10, 12, 14, 16, 18]);
  assert.ok(low.percentile <= 18);
  assert.ok(low.zScore < -1.5);
  assert.equal(low.reversionToMedianPct, 75); // (14 - 8)/8 = +75%

  // Giá trị ở đỉnh cao hơn max (22 > 18) -> phân vị rất cao (> 80%) & hồi quy âm
  const high = computeEmpiricalPercentile(22, [10, 12, 14, 16, 18]);
  assert.ok(high.percentile >= 82);
  assert.ok(high.zScore > 1.5);
  assert.ok(high.reversionToMedianPct < 0);
});

test('2. classifyPercentileZone phân loại chính xác 5 vùng phân vị', () => {
  assert.equal(classifyPercentileZone(12).code, 'DEEP_DISCOUNT');
  assert.equal(classifyPercentileZone(32).code, 'ATTRACTIVE');
  assert.equal(classifyPercentileZone(50).code, 'FAIR_MEDIAN');
  assert.equal(classifyPercentileZone(72).code, 'ELEVATED');
  assert.equal(classifyPercentileZone(90).code, 'EXPENSIVE_PEAK');
});

test('3. computeSelfValuationPercentile chạy chuẩn trên dữ liệu kiểm toán thật của FPT.json', () => {
  const fpt = JSON.parse(fs.readFileSync(path.resolve('data/financials/FPT.json'), 'utf8'));
  const res = computeSelfValuationPercentile({
    financials: fpt,
    historicalBands: fpt.valuationMultiples?.historicalBands,
  });

  assert.equal(res.hasData, true);
  assert.ok(res.pe && res.pb);
  assert.equal(res.pe.history.length, 4);
  assert.equal(res.pb.history.length, 4);
  // FPT hiện có PE=10.71 < min 4 năm (10.95) -> phải nằm vùng rất rẻ lịch sử (<= 20%)
  assert.ok(res.compositePercentile <= 25);
  assert.ok(res.cheaperThanPct >= 75);
  assert.ok(res.compositeReversionPct > 0);
});

test('4. Fallback an toàn sang historicalBands (P25/P50/P75) khi chưa có mảng yearly', () => {
  const res = computeSelfValuationPercentile({
    financials: { yearly: [] },
    historicalBands: {
      peBand: { p25: 10, p50: 13, p75: 16, mean: 13, current: 10, yearsUsed: 5 },
      pbBand: { p25: 1.5, p50: 2.0, p75: 2.5, mean: 2.0, current: 1.5, yearsUsed: 5 },
    },
  });
  assert.equal(res.hasData, true);
  assert.ok(res.compositePercentile >= 15 && res.compositePercentile <= 35);
  assert.equal(res.zone.code, 'ATTRACTIVE');
});

console.log(`\n🎉 Hoàn thành test Self-Valuation Percentile Gauge: ${passed} test cases PASS.`);
