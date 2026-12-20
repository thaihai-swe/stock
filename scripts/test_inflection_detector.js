import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { detectBusinessInflection } from '../src/utils/inflectionPointDetector.js';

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

test('1. Quét điểm uốn trên dữ liệu kiểm toán thật FPT.json, HPG.json & ACB.json', () => {
  for (const file of ['FPT.json', 'HPG.json', 'ACB.json']) {
    const data = JSON.parse(fs.readFileSync(path.resolve('data/financials', file), 'utf8'));
    const res = detectBusinessInflection(data);
    assert.equal(res.hasData, true, `${file} phải có dữ liệu`);
    assert.equal(res.signals.length, 4, `${file} phải trả về đủ 4 tín hiệu`);
    assert.ok(res.totalScore >= 0 && res.totalScore <= 100);
    assert.ok(res.timeline.length >= 3);
  }
});

test('2. Phát hiện chuẩn CONFIRMED_INFLECTION khi 4 tín hiệu đảo chiều cùng hội tụ', () => {
  const mockTurnaround = {
    quarterly: [
      {
        period: '2025-Q3',
        revenue: 1000,
        grossProfit: 180, // 18.0%
        netIncomeParent: 80,
        constructionInProgress: 500,
        fixedAssets: 1000,
        totalAssets: 3000,
        inventory: 400,
      },
      {
        period: '2025-Q4',
        revenue: 900,     // giảm -10%
        grossProfit: 171, // 19.0% (bắt đầu nhích)
        netIncomeParent: 60, // giảm -25%
        constructionInProgress: 600,
        fixedAssets: 1000,
        totalAssets: 3100,
        inventory: 420,
      },
      {
        period: '2026-Q1',
        revenue: 1150,    // bật tăng +27.8% (đảo chiều)
        grossProfit: 253, // 22.0% (+400 bps sau 2 kỳ!)
        netIncomeParent: 110, // bật tăng +83.3%
        constructionInProgress: 200, // giảm -66.7% (nghiệm thu dự án!)
        fixedAssets: 1400, // tăng +40% (kết chuyển TSCĐ!)
        totalAssets: 3200,
        inventory: 340,   // xả tồn kho -19% trong khi DT tăng +27.8%!
      },
    ],
  };

  const res = detectBusinessInflection(mockTurnaround);
  assert.equal(res.hasData, true);
  assert.equal(res.strongCount, 4);
  assert.equal(res.totalScore, 100);
  assert.equal(res.stage.code, 'CONFIRMED_INFLECTION');
});

test('3. Gắn cờ NO_BOTTOM_YET khi doanh thu, LNST, biên gộp cùng giảm & tồn kho phình to', () => {
  const mockDowntrend = {
    quarterly: [
      { period: '2025-Q3', revenue: 1000, grossProfit: 250, netIncomeParent: 120, inventory: 200, totalAssets: 2000 },
      { period: '2025-Q4', revenue: 950,  grossProfit: 209, netIncomeParent: 90,  inventory: 240, totalAssets: 2050 },
      { period: '2026-Q1', revenue: 820,  grossProfit: 147, netIncomeParent: 50,  inventory: 320, totalAssets: 2100 },
    ],
  };
  const res = detectBusinessInflection(mockDowntrend);
  assert.equal(res.hasData, true);
  assert.equal(res.stage.code, 'NO_BOTTOM_YET');
  assert.ok(res.totalScore < 32);
});

console.log(`\n🎉 Hoàn thành test Business Inflection Detector: ${passed} test cases PASS.`);
