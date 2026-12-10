import assert from 'node:assert/strict';
import {
  computeStockPerformance,
  computeSymbolCapitalMetrics,
  computePortfolioCapitalMetrics,
  computeXirr,
  computePortfolioXirr,
  CAPITAL_MODES,
} from '../src/utils/stockAnalytics.js';
import { matchSellOrder, computePortfolio } from '../server/services/matchingService.js';
import {
  computeCorrelationMatrix,
  buildTargetWeightPreset,
  computeRebalancePlan,
  computePositionSizing,
} from '../src/utils/portfolioOptimizer.js';
import {
  computePeriodicProfitContribution,
  simulateMarketShock,
  simulatePortfolioWhatIf,
} from '../src/utils/scenarioAnalytics.js';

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

const M = 1_000_000;

// === PHẦN A: VỐN THỰC & ROI ĐẢO HÀNG (PER-STOCK & PORTFOLIO) ===
test('1. Đảo hàng cơ bản (Per-stock): Mua 10tr -> Bán 11tr -> Mua 10tr -> Bán 12tr => Vốn 10tr, ROI 30%', () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-10' },
    { id: 'b2', symbol: 'FPT', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-02-10' },
  ];
  const sells = [
    { id: 's1', symbol: 'FPT', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-01-20', matchedLots: [{ buyOrderId: 'b1', buyDate: '2026-01-10' }] },
    { id: 's2', symbol: 'FPT', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-02-20', matchedLots: [{ buyOrderId: 'b2', buyDate: '2026-02-10' }] },
  ];

  const fpt = computeStockPerformance(buys, sells, [], {}).stockList[0];
  assert.equal(fpt.peakNetCapital, 10 * M);
  assert.equal(fpt.totalBuyVolume, 20 * M);
  assert.equal(fpt.capitalTurnover, 2);
  assert.equal(fpt.roundTrips, 2);
  assert.equal(fpt.roiPct, 30);
});

test('2. Lãi kép: Mua 10tr -> Bán 12tr -> Mua 12tr -> Bán 14.4tr => Peak Net 10tr (+44%), Peak Active 12tr (+36.67%)', () => {
  const buys = [
    { id: 'b1', symbol: 'MBB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-05' },
    { id: 'b2', symbol: 'MBB', quantity: 1000, price: 12_000, totalCost: 12 * M, costPerShare: 12_000, remainingQty: 0, date: '2026-02-05' },
  ];
  const sells = [
    { id: 's1', symbol: 'MBB', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-01-20', matchedLots: [{ buyDate: '2026-01-05' }] },
    { id: 's2', symbol: 'MBB', quantity: 1000, price: 14_400, netRevenue: 14.4 * M, totalCost: 12 * M, profitLoss: 2.4 * M, date: '2026-02-20', matchedLots: [{ buyDate: '2026-02-05' }] },
  ];

  const mbb = computeStockPerformance(buys, sells, [], {}).stockList[0];
  assert.equal(mbb.peakNetCapital, 10 * M);
  assert.equal(mbb.peakActiveCost, 12 * M);
  assert.equal(mbb.roiByPeakNet, 44);
  assert.equal(mbb.roiByPeakActive, 36.67);
  assert.equal(mbb.roiByGrossBuy, 20);
});

test('3. Đảo hàng xuyên mã (Portfolio-level): Bán FPT 11tr -> Mua MBB 10tr => Vốn thực danh mục vẫn 10tr (Xoay 2.0x)', () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-05' },
    { id: 'b2', symbol: 'MBB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-20' },
  ];
  const sells = [
    { id: 's1', symbol: 'FPT', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-01-20', matchedLots: [{ buyDate: '2026-01-05' }] },
    { id: 's2', symbol: 'MBB', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-02-15', matchedLots: [{ buyDate: '2026-01-20' }] },
  ];

  const portCap = computePortfolioCapitalMetrics({ buyOrders: buys, sellOrders: sells, dividends: [] });
  assert.equal(portCap.peakNetCapital, 10 * M);
  assert.equal(portCap.totalBuyVolume, 20 * M);
  assert.equal(portCap.capitalTurnover, 2);
});

test('4. Cổ tức cổ phiếu (0đ buyOrder + STOCK dividend) không đếm trùng số lượng khi tất toán', () => {
  const buys = [
    { id: 'b1', symbol: 'ACB', quantity: 1000, price: 20_000, totalCost: 20 * M, costPerShare: 20_000, remainingQty: 0, date: '2026-01-05' },
    { id: 'b2', symbol: 'ACB', quantity: 150, price: 0, totalCost: 0, costPerShare: 0, remainingQty: 0, date: '2026-03-01' },
  ];
  const divs = [
    { id: 'd1', symbol: 'ACB', type: 'STOCK', quantity: 150, date: '2026-03-01' },
  ];
  const sells = [
    { id: 's1', symbol: 'ACB', quantity: 1150, price: 20_000, netRevenue: 23 * M, totalCost: 20 * M, profitLoss: 3 * M, date: '2026-04-01', matchedLots: [{ buyDate: '2026-01-05' }, { buyDate: '2026-03-01' }] },
  ];

  const metrics = computeSymbolCapitalMetrics({ allBuys: buys, allSells: sells, allDivs: divs });
  assert.equal(metrics.peakNetCapital, 20 * M);
  assert.equal(metrics.roundTrips, 1);
});

// === PHẦN B: CHUẨN HÓA PHÍ MÔI GIỚI + THUẾ BÁN CK 0.1% ===
test('5. matchSellOrder tách bạch & trừ đủ Phí môi giới (0.15%) + Thuế TNCN bán (0.1%)', () => {
  const buys = [
    { id: 'b1', symbol: 'HPG', quantity: 1000, price: 25_000, costPerShare: 25_000, remainingQty: 1000, date: '2026-01-05', feePct: 0 },
  ];
  const res = matchSellOrder('HPG', 1000, 30_000, buys, 0.15, 'fifo', 0.1);
  assert.equal(res.grossRevenue, 30 * M);
  assert.equal(res.fee, 45_000);
  assert.equal(res.tax, 30_000);
  assert.equal(res.netRevenue, 30 * M - 45_000 - 30_000);
  assert.equal(res.profitLoss, res.netRevenue - 25 * M);

  const port = computePortfolio(buys)[0];
  assert.equal(port.breakEvenPrice, Math.round(25_000 / 0.9975));
});

// === PHẦN C: MA TRẬN TƯƠNG QUAN & TÁI CÂN BẰNG LÔ 100 CP ===
test('6. computeCorrelationMatrix tính đúng tương quan thuận (+1), nghịch (-1) và cảnh báo đồng pha', () => {
  const baseTs = Math.floor(new Date('2026-01-01T00:00:00Z').getTime() / 1000);
  const t = [];
  const cA = [100];
  const cB = [50];
  const cC = [80];
  const moves = [0.02, -0.01, 0.03, -0.02, 0.015, 0.01, -0.025, 0.02, -0.01, 0.03, -0.015, 0.02, 0.01, -0.02, 0.025];
  t.push(baseTs);
  for (let i = 0; i < moves.length; i++) {
    t.push(baseTs + (i + 1) * 86400);
    cA.push(cA[i] * (1 + moves[i]));
    cB.push(cB[i] * (1 + moves[i])); // Đồng pha hoàn toàn với A
    cC.push(cC[i] * (1 - moves[i])); // Ngược pha hoàn toàn với A
  }

  const corr = computeCorrelationMatrix(['AAA', 'BBB', 'CCC'], {
    AAA: { t, c: cA },
    BBB: { t, c: cB },
    CCC: { t, c: cC },
  });

  assert.equal(corr.hasRealCandleData, true);
  assert.equal(corr.matrix[0][1].r, 1);
  assert.equal(corr.matrix[0][2].r, -1);
  assert.equal(corr.highRiskPairs.length, 1);
  assert.equal(corr.highRiskPairs[0].symA, 'AAA');
  assert.equal(corr.highRiskPairs[0].symB, 'BBB');
});

test('7. computeRebalancePlan làm tròn chuẩn lô 100 cp, hỗ trợ nạp thêm tiền & Risk Parity', () => {
  const portfolio = [
    { symbol: 'FPT', totalQty: 1000, avgCost: 100_000 }, // 100tr (71.4%)
    { symbol: 'MBB', totalQty: 2000, avgCost: 20_000 },  // 40tr (28.6%)
  ];
  const marketPrices = {
    FPT: { price: 100_000 },
    MBB: { price: 20_000 },
  };

  // Tỷ trọng đều 50/50 + nạp thêm 20tr => tổng mục tiêu 160tr (mỗi mã 80tr)
  // FPT: đang 100tr -> mục tiêu 80tr => bán 200 cp (-20tr)
  // MBB: đang 40tr -> mục tiêu 80tr => mua 2000 cp (+40tr)
  const weights = buildTargetWeightPreset(portfolio, marketPrices, 'equal');
  assert.equal(weights.FPT, 50);
  assert.equal(weights.MBB, 50);

  const plan = computeRebalancePlan({
    portfolio,
    marketPrices,
    targetWeights: weights,
    extraCash: 20 * M,
    lotSize: 100,
    feePct: 0.15,
    taxPct: 0.1,
  });

  const fptItem = plan.items.find(i => i.symbol === 'FPT');
  const mbbItem = plan.items.find(i => i.symbol === 'MBB');

  assert.equal(fptItem.action, 'SELL');
  assert.equal(fptItem.tradeQty, 200);
  assert.equal(fptItem.tradeQty % 100, 0);
  assert.equal(mbbItem.action, 'BUY');
  assert.equal(mbbItem.tradeQty, 2000);
  assert.equal(mbbItem.tradeQty % 100, 0);
  assert.equal(fptItem.postWeightPct, 50);
  assert.equal(mbbItem.postWeightPct, 50);

  // Risk Parity: mã biến động thấp hơn (FPT 15%) nhận tỷ trọng cao hơn mã biến động cao (MBB 30%)
  const rpWeights = buildTargetWeightPreset(portfolio, marketPrices, 'risk_parity', { FPT: 15, MBB: 30 });
  assert.ok(rpWeights.FPT > rpWeights.MBB);
  assert.equal(Math.round(rpWeights.FPT + rpWeights.MBB), 100);
});

// === PHẦN D: CHUYỂN ĐỔI CAPITAL MODE & LỌC CHU KỲ ===
test('8. Chuyển đổi capitalMode & Lọc chu kỳ YTD hoạt động chính xác', () => {
  const buys = [
    { id: 'b1', symbol: 'VCB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2025-11-15' },
    { id: 'b2', symbol: 'VCB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-03-10' },
  ];
  const sells = [
    { id: 's1', symbol: 'VCB', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-02-10', matchedLots: [{ buyDate: '2025-11-15' }] },
    { id: 's2', symbol: 'VCB', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-04-10', matchedLots: [{ buyDate: '2026-03-10' }] },
  ];

  const rNet = computeStockPerformance(buys, sells, [], {}, { startDate: '2026-01-01', endDate: '2026-12-31', capitalMode: CAPITAL_MODES.PEAK_NET }).stockList[0];
  const rGross = computeStockPerformance(buys, sells, [], {}, { startDate: '2026-01-01', endDate: '2026-12-31', capitalMode: CAPITAL_MODES.GROSS_BUY }).stockList[0];

  assert.equal(rNet.openingCostBasis, 10 * M);
  assert.equal(rNet.roiPct, 30);
  assert.equal(rGross.totalInvested, 20 * M);
  assert.equal(rGross.roiPct, 15);
});

// === PHẦN E: XIRR (%/NĂM) THEO DÒNG TIỀN THỰC ===
test('9. computeXirr tính chính xác +20%/năm (1 năm), -20%/năm (lỗ) và bỏ qua kỳ < 30 ngày', () => {
  // 1 năm tròn: -10tr -> +12tr => +20.00%/năm
  const r1 = computeXirr([
    { date: '2025-01-01', amount: -10 * M },
    { date: '2026-01-01', amount: 12 * M },
  ]);
  assert.equal(r1.xirrPct, 20);
  assert.equal(r1.isShortTerm, false);

  // Lỗ -20% trong 1 năm tròn
  const rLoss = computeXirr([
    { date: '2025-01-01', amount: -10 * M },
    { date: '2026-01-01', amount: 8 * M },
  ]);
  assert.equal(rLoss.xirrPct, -20);

  // Ngắn hạn 10 ngày (< 30 ngày) -> null + isShortTerm = true (tránh nhiễu cực đoan)
  const rShort = computeXirr([
    { date: '2026-01-01', amount: -10 * M },
    { date: '2026-01-11', amount: 11 * M },
  ]);
  assert.equal(rShort.xirrPct, null);
  assert.equal(rShort.isShortTerm, true);
  assert.equal(rShort.spanDays, 10);
});

test('10. computePortfolioXirr & per-stock XIRR hoạt động chính xác với đảo hàng + cổ tức', () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2025-01-01' },
    { id: 'b2', symbol: 'FPT', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2025-07-02' },
  ];
  const sells = [
    { id: 's1', symbol: 'FPT', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2025-07-02', matchedLots: [{ buyDate: '2025-01-01' }] },
    { id: 's2', symbol: 'FPT', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-01-01', matchedLots: [{ buyDate: '2025-07-02' }] },
  ];

  // Đảo hàng 1 năm: -10tr (t=0), +1tr (t=0.5), +12tr (t=1.0) => XIRR > 30% (~31.4%/năm)
  const fpt = computeStockPerformance(buys, sells, [], {}).stockList[0];
  assert.ok(fpt.xirrPct > 30 && fpt.xirrPct < 33, `Expected XIRR ~31.4%, got ${fpt.xirrPct}`);

  const portXirr = computePortfolioXirr({ buyOrders: buys, sellOrders: sells, dividends: [], portfolio: [], marketPrices: {} });
  assert.equal(portXirr.xirrPct, fpt.xirrPct);
});

// === PHẦN F: ĐÓNG GÓP LỢI NHUẬN THEO THỜI GIAN & KỊCH BẢN WHAT-IF ===
test('11. computePeriodicProfitContribution gom nhóm Tháng/Quý, gồm cả tháng chỉ có cổ tức & tính điểm % vốn', () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 1000, price: 100_000, totalCost: 100 * M, costPerShare: 100_000, remainingQty: 0, date: '2026-01-05' },
  ];
  const sells = [
    { id: 's1', symbol: 'FPT', quantity: 500, price: 120_000, netRevenue: 60 * M, totalCost: 50 * M, profitLoss: 10 * M, date: '2026-01-20' },
    { id: 's2', symbol: 'MBB', quantity: 1000, price: 22_000, netRevenue: 22 * M, totalCost: 25 * M, profitLoss: -3 * M, date: '2026-01-25' },
  ];
  const divs = [
    { id: 'd1', symbol: 'REE', type: 'CASH', netAmount: 2 * M, date: '2026-02-15' },
  ];

  // Theo tháng: Tháng 01 (+7tr từ FPT +10tr & MBB -3tr), Tháng 02 (+2tr chỉ từ cổ tức REE)
  const monthly = computePeriodicProfitContribution({ buyOrders: buys, sellOrders: sells, dividends: divs, granularity: 'month' });
  assert.equal(monthly.periods.length, 2);
  assert.equal(monthly.periods[0].key, '2026-01');
  assert.equal(monthly.periods[0].totalReturn, 7 * M);
  assert.equal(monthly.periods[0].contributionPctPts, 7);
  assert.equal(monthly.periods[0].topContributor.symbol, 'FPT');
  assert.equal(monthly.periods[0].worstContributor.symbol, 'MBB');
  assert.equal(monthly.periods[1].key, '2026-02');
  assert.equal(monthly.periods[1].cashDividend, 2 * M);
  assert.equal(monthly.summary.finalCumulativePL, 9 * M);

  // Theo quý: gộp cả 2 tháng vào 2026-Q1 (+9tr)
  const quarterly = computePeriodicProfitContribution({ buyOrders: buys, sellOrders: sells, dividends: divs, granularity: 'quarter' });
  assert.equal(quarterly.periods.length, 1);
  assert.equal(quarterly.periods[0].label, 'Q1/2026');
  assert.equal(quarterly.periods[0].totalReturn, 9 * M);
});

test('12. simulateMarketShock & simulatePortfolioWhatIf tính chuẩn tác động Beta, NAV & chuyển dịch ngành', () => {
  const portfolio = [
    { symbol: 'SSI', totalQty: 1000, avgCost: 30_000 }, // 30tr, Beta 1.5, Tài chính
    { symbol: 'REE', totalQty: 1000, avgCost: 70_000 }, // 70tr, Beta 0.5, Tiện ích
  ];
  const marketPrices = { SSI: { price: 30_000 }, REE: { price: 70_000 } };
  const fundamentalsMap = {
    SSI: { sector: 'Tài chính', technicals: { beta: 1.5 } },
    REE: { sector: 'Tiện ích', technicals: { beta: 0.5 } },
    FPT: { sector: 'Công nghệ', technicals: { beta: 0.9 } },
  };

  // Sốc VN-Index -10%: SSI giảm -15% (-4.5tr), REE giảm -5% (-3.5tr) => Tổng CP giảm -8tr (-8%), có 100tr tiền mặt => NAV giảm -4%
  const shock = simulateMarketShock({ portfolio, marketPrices, fundamentalsMap, cashBalance: 100 * M, vnindexChangePct: -10 });
  assert.equal(shock.summary.portfolioBeta, 0.8);
  assert.equal(shock.summary.totalDeltaVal, -8 * M);
  assert.equal(shock.summary.stockImpactPct, -8);
  assert.equal(shock.summary.navImpactPct, -4);
  assert.equal(shock.summary.hardestHit.symbol, 'SSI');

  // What-If: Bán hết 1000 SSI (beta 1.5) & Mua 300 FPT (giá 100k = 30tr, beta 0.9) => Beta giảm từ 0.8 xuống 0.62, thêm ngành Công nghệ 30%
  const whatIf = simulatePortfolioWhatIf({
    portfolio,
    marketPrices,
    fundamentalsMap,
    cashBalance: 10 * M,
    actions: [
      { type: 'SELL', symbol: 'SSI', quantity: 1000, price: 30_000 },
      { type: 'BUY', symbol: 'FPT', quantity: 300, price: 100_000 },
    ],
  });
  assert.equal(whatIf.before.portfolioBeta, 0.8);
  assert.equal(whatIf.after.portfolioBeta, 0.62);
  assert.ok(whatIf.deltas.betaDelta < 0);
  const techSector = whatIf.sectorComparison.find(s => s.sector === 'Công nghệ');
  assert.equal(techSector.beforePct, 0);
  assert.equal(techSector.afterPct, 30);
});

// === PHẦN G: MÁY TÍNH KHỐI LƯỢNG VÀO LỆNH (POSITION SIZING LÔ 100 CP) ===
test('13. computePositionSizing tính chuẩn lô 100 cp theo ngân sách rủi ro, trần tỷ trọng & R:R', () => {
  // Vốn 100tr, rủi ro 2% (2tr), vào 20k, SL 18k (rủi ro 2k/cp), TP 26k (lãi 6k/cp), phí 0%, trần 50%
  // => 2tr / 2k = 1000 cp, R:R = 6k / 2k = 3.0:1
  const s1 = computePositionSizing({
    totalCapital: 100 * M,
    riskPct: 2,
    entryPrice: 20_000,
    stopLossPrice: 18_000,
    targetPrice: 26_000,
    maxPositionWeightPct: 50,
    feePct: 0,
    lotSize: 100,
  });
  assert.equal(s1.isValid, true);
  assert.equal(s1.recommendedShares, 1000);
  assert.equal(s1.recommendedShares % 100, 0);
  assert.equal(s1.actualRiskVnd, 2 * M);
  assert.equal(s1.rrRatio, 3);
  assert.equal(s1.limitedBy, 'risk_budget');

  // SL rất sát (vào 20k, SL 19.8k => theo rủi ro mua tới 10,000 cp = 200tr > vốn!), trần tỷ trọng 25% => kẹp ở 1,200 cp (24tr)
  const s2 = computePositionSizing({
    totalCapital: 100 * M,
    riskPct: 2,
    entryPrice: 20_000,
    stopLossPrice: 19_800,
    maxPositionWeightPct: 25,
    feePct: 0,
    lotSize: 100,
  });
  assert.equal(s2.isValid, true);
  assert.equal(s2.recommendedShares, 1200);
  assert.equal(s2.limitedBy, 'weight_cap');

  // SL >= Entry -> không hợp lệ
  const s3 = computePositionSizing({ totalCapital: 100 * M, riskPct: 2, entryPrice: 20_000, stopLossPrice: 21_000 });
  assert.equal(s3.isValid, false);
});

if (!process.exitCode) {
  console.log(`\n🎉 All ${passed} portfolio analytics, XIRR, tax, correlation, rebalancer, contribution, What-If & position sizing tests passed!`);
}
