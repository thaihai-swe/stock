import assert from 'node:assert/strict';
import {
  classifyConfluenceQuadrant,
  buildConfluenceMatrix,
  classifyGrahamNetCashTier,
  filterAndRankNetCashStocks,
} from '../src/utils/confluenceAndDeepValue.js';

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

test('1. classifyConfluenceQuadrant phân loại chính xác 4 góc phần tư Cơ Bản × Kỹ Thuật', () => {
  assert.equal(classifyConfluenceQuadrant({ marginOfSafety: 25, techScore: 40 }).id, 'GOLDEN_BUY');
  assert.equal(classifyConfluenceQuadrant({ marginOfSafety: 25, techScore: -20 }).id, 'FALLING_KNIFE');
  assert.equal(classifyConfluenceQuadrant({ marginOfSafety: 2, techScore: 35 }).id, 'MOMENTUM_HOLD');
  assert.equal(classifyConfluenceQuadrant({ marginOfSafety: -15, techScore: -30 }).id, 'DANGER_EXIT');
});

test('2. buildConfluenceMatrix lọc chuẩn theo phạm vi Danh mục & sắp xếp theo MoS giảm dần', () => {
  const stocks = [
    { symbol: 'FPT', marginOfSafety: 15, techScore: 30 },
    { symbol: 'HPG', marginOfSafety: 28, techScore: 20 },
    { symbol: 'SHB', marginOfSafety: 30.5, techScore: -35 },
    { symbol: 'VNM', marginOfSafety: -5, techScore: -10 },
  ];
  const all = buildConfluenceMatrix(stocks, { portfolioSymbols: ['FPT', 'SHB'], scope: 'ALL' });
  assert.equal(all.total, 4);
  assert.equal(all.buckets.GOLDEN_BUY.length, 2);
  assert.equal(all.buckets.GOLDEN_BUY[0].symbol, 'HPG'); // MoS 28% > 15%
  assert.equal(all.buckets.FALLING_KNIFE[0].symbol, 'SHB');
  assert.equal(all.buckets.DANGER_EXIT[0].symbol, 'VNM');

  const onlyPort = buildConfluenceMatrix(stocks, { portfolioSymbols: ['FPT', 'SHB'], scope: 'PORTFOLIO' });
  assert.equal(onlyPort.total, 2);
});

test('3. classifyGrahamNetCashTier & filterAndRankNetCashStocks lọc loại trừ ngân hàng & xếp hạng chuẩn', () => {
  const stocks = [
    { symbol: 'ACB', isBank: true, hasFinancials: true, marketCapBn: 100000, cashTotalBn: 150000, totalDebtBn: 140000, netCashBn: 10000, netCashToMarketCapPct: 10, pb: 1.2 },
    { symbol: 'VEA', isBank: false, hasFinancials: true, marketCapBn: 50000, cashTotalBn: 20000, totalDebtBn: 500, netCashBn: 19500, netCashToMarketCapPct: 39, pb: 1.5 },
    { symbol: 'FPT', isBank: false, hasFinancials: true, marketCapBn: 150000, cashTotalBn: 30524, totalDebtBn: 19308, netCashBn: 11216, netCashToMarketCapPct: 7.5, pb: 2.6 },
    { symbol: 'HPG', isBank: false, hasFinancials: true, marketCapBn: 170000, cashTotalBn: 25000, totalDebtBn: 75000, netCashBn: -50000, netCashToMarketCapPct: -29.4, pb: 1.4 },
    { symbol: 'DEEP', isBank: false, hasFinancials: true, marketCapBn: 1000, cashTotalBn: 200, totalDebtBn: 50, netCashBn: 150, netCashToMarketCapPct: 15, pb: 0.75 },
  ];

  assert.equal(classifyGrahamNetCashTier(stocks[0]).code, 'BANK_EXEMPT');
  assert.equal(classifyGrahamNetCashTier(stocks[1]).code, 'NET_CASH_BARGAIN');
  assert.equal(classifyGrahamNetCashTier(stocks[4]).code, 'NET_CASH_BELOW_BOOK');

  const res = filterAndRankNetCashStocks(stocks, { excludeBanks: true, onlyPositiveNetCash: true });
  assert.equal(res.items.length, 3);
  assert.equal(res.items[0].symbol, 'VEA');  // 39%
  assert.equal(res.items[1].symbol, 'DEEP'); // 15%
  assert.equal(res.items[2].symbol, 'FPT');  // 7.5%
  assert.equal(res.stats.topNetCashStock.symbol, 'VEA');
});

console.log(`\n🎉 Hoàn thành test Confluence Matrix & Graham Net-Cash Scanner: ${passed} test cases PASS.`);
