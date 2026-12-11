import assert from 'node:assert/strict';
import {
  computeStockPerformance,
  computeSymbolCapitalMetrics,
  computePortfolioCapitalMetrics,
  computeBenchmarkComparison,
  CAPITAL_MODES,
} from '../src/utils/stockAnalytics.js';
import { computeTradeExpectancyAnalytics } from '../src/utils/strategyAnalytics.js';
import {
  computeMacroPortfolioAlignment,
  computeEarningsSeasonRadar,
} from '../src/utils/portfolioMacroEarnings.js';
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
import {
  computePortfolioFundamentalXRay,
  computeVnindexHorizonReturns,
  computeRelativeStrengthRanking,
} from '../src/utils/portfolioXRay.js';
import {
  computePortfolioMoneyFlowRadar,
  computePortfolioPhilosophies,
} from '../src/utils/portfolioIntelligence.js';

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

  const resDefaultFee = matchSellOrder('HPG', 1000, 30_000, buys);
  assert.equal(resDefaultFee.feePct, 0);
  assert.equal(resDefaultFee.fee, 0);
  assert.equal(resDefaultFee.tax, 30_000);

  const port = computePortfolio(buys)[0];
  assert.equal(port.breakEvenPrice, Math.round(25_000 / 0.999));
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

// === PHẦN E: ĐÓNG GÓP LỢI NHUẬN THEO THỜI GIAN & KỊCH BẢN WHAT-IF ===
test('9. computePeriodicProfitContribution gom nhóm Tháng/Quý, gồm cả tháng chỉ có cổ tức & tính điểm % vốn', () => {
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

test('10. simulateMarketShock & simulatePortfolioWhatIf tính chuẩn tác động Beta, NAV & chuyển dịch ngành', () => {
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

// === PHẦN F: MÁY TÍNH KHỐI LƯỢNG VÀO LỆNH (POSITION SIZING LÔ 100 CP) ===
test('11. computePositionSizing tính chuẩn lô 100 cp theo ngân sách rủi ro, trần tỷ trọng & R:R', () => {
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

// === PHẦN G: PORTFOLIO FUNDAMENTAL X-RAY & RELATIVE STRENGTH (RS RANKING) ===
test('12. computePortfolioFundamentalXRay tính P/E điều hòa gia quyền, ROE & đối chiếu VN-Index', () => {
  const portfolio = [
    { symbol: 'ACB', totalQty: 2000, avgCost: 25_000 }, // 50tr (50%)
    { symbol: 'FPT', totalQty: 500, avgCost: 100_000 }, // 50tr (50%)
  ];
  const marketPrices = { ACB: { price: 25_000 }, FPT: { price: 100_000 } };
  const fundamentalsMap = {
    ACB: { sector: 'Ngân hàng', valuation: { pe: 6, pb: 1.2, marginOfSafety: 25, threeLayerDecision: { compositeScore: 8.2 } }, profitability: { roe: 20 }, dividends: { yield: 4 } },
    FPT: { sector: 'Công nghệ', valuation: { pe: 18, pb: 4.0, marginOfSafety: 10, threeLayerDecision: { compositeScore: 7.4 } }, profitability: { roe: 24 }, dividends: { yield: 2 } },
  };

  // Weighted Harmonic Mean P/E = 1 / (0.5/6 + 0.5/18) = 1 / (4/36) = 9.0x
  const xray = computePortfolioFundamentalXRay({
    portfolio,
    marketPrices,
    fundamentalsMap,
    vnindexBenchmark: { pe: 12, pb: 1.8, roe: 15 },
  });

  assert.equal(xray.summary.portfolioPE, 9);
  assert.equal(xray.summary.portfolioROE, 22);
  assert.equal(xray.summary.portfolioDivYield, 3);
  assert.equal(xray.summary.peVsVnindexPct, -25);
  assert.equal(xray.summary.roeVsVnindexPts, 7);
  assert.equal(xray.summary.zoneBreakdown.cheapPct, 50);
  assert.equal(xray.summary.verdictTone, 'good');
});

test('13. computeRelativeStrengthRanking & computeVnindexHorizonReturns xếp hạng Leader vs Laggard chính xác', () => {
  const nowSec = Math.floor(new Date('2026-06-01T00:00:00Z').getTime() / 1000);
  const vnOhlc = {
    t: [nowSec - 365 * 86400, nowSec - 180 * 86400, nowSec - 90 * 86400, nowSec - 30 * 86400, nowSec],
    c: [1000, 1050, 1100, 1150, 1200], // 1Y +20%, 6M +14.29%, 3M +9.09%, 1M +4.35%
  };
  const vnRet = computeVnindexHorizonReturns(vnOhlc);
  assert.equal(vnRet.hasRealData, true);
  assert.equal(vnRet.y1, 20);

  const rs = computeRelativeStrengthRanking({
    portfolio: [
      { symbol: 'FPT', totalQty: 1000, avgCost: 100_000 },
      { symbol: 'HPG', totalQty: 1000, avgCost: 25_000 },
    ],
    watchlist: [{ symbol: 'MWG' }],
    fundamentalsMap: {
      FPT: { performance: { m1: 15, m3: 30, m6: 40, y1: 60, range52wPercent: 92 } }, // Leader
      HPG: { performance: { m1: -8, m3: -15, m6: -10, y1: -5, range52wPercent: 18 } }, // Laggard
      MWG: { performance: { m1: 8, m3: 18, m6: 20, y1: 30, range52wPercent: 70 } },
    },
    vnindexReturns: vnRet,
    includeWatchlist: true,
  });

  assert.equal(rs.items.length, 3);
  assert.equal(rs.items[0].symbol, 'FPT');
  assert.equal(rs.items[0].tier, 'leader');
  assert.equal(rs.items[2].symbol, 'HPG');
  assert.equal(rs.items[2].tier, 'laggard');
  assert.equal(rs.summary.leadersCount, 2);
  assert.equal(rs.summary.laggardsCount, 1);
});

// === PHẦN H: RADAR DÒNG TIỀN LỚN & 4 TRIẾT LÝ ĐẦU TƯ KINH ĐIỂN ===
test('14. computePortfolioMoneyFlowRadar tổng hợp đúng CMF, tỷ trọng tích lũy/phân phối, POC & cảnh báo Wyckoff', () => {
  const portfolio = [
    { symbol: 'ACB', totalQty: 3000, avgCost: 20_000 }, // 60tr (60%)
    { symbol: 'HPG', totalQty: 1600, avgCost: 25_000 }, // 40tr (40%)
  ];
  const marketPrices = { ACB: { price: 22_000 }, HPG: { price: 24_000 } };
  const financialsBySymbol = {
    ACB: {
      marketProfile: {
        moneyFlow: { cmf: 0.14, cmfStatus: 'ACCUMULATION', obvTrend: 'BULLISH_FLOW', vpci: 1.1 },
        volumeAtPrice: { poc: { priceMid: 20_000 } }, // Giá 22k > POC 20k (+10%)
        wyckoffEffort: { effortWithoutResultDetected: false, state: 'BALANCED_MARKET' },
        tailRisk: { var95: 2.1 },
        archetype: { name: 'Tích Lũy Nền Chặt' },
      },
    },
    HPG: {
      marketProfile: {
        moneyFlow: { cmf: -0.11, cmfStatus: 'DISTRIBUTION', obvTrend: 'BEARISH_FLOW', vpci: -0.5 },
        volumeAtPrice: { poc: { priceMid: 26_000 } }, // Giá 24k < POC 26k (-7.69%)
        wyckoffEffort: { effortWithoutResultDetected: true, state: 'EFFORT_NO_RESULT' },
        tailRisk: { var95: 3.4 },
        archetype: { name: 'Phân Phối Vùng Đỉnh' },
      },
    },
  };

  const radar = computePortfolioMoneyFlowRadar({ portfolio, marketPrices, financialsBySymbol });
  assert.equal(radar.summary.coveragePct, 100);
  assert.equal(radar.summary.abovePocCount, 1);
  assert.equal(radar.summary.belowPocCount, 1);
  assert.equal(radar.summary.wyckoffAlertsCount, 1);
  assert.ok(radar.summary.accumulationWeightPct > 60);
  assert.equal(radar.items[0].symbol, 'ACB');
  assert.equal(radar.items[0].flowSignal, 'strong_accumulation');
  assert.equal(radar.items[1].flowSignal, 'strong_distribution');
});

test('15. computePortfolioPhilosophies xác định đúng phong cách chủ đạo & mã lệch chuẩn', () => {
  const portfolio = [
    { symbol: 'FPT', totalQty: 700, avgCost: 100_000 }, // 70tr (70%) - chuẩn Buffett + Lynch
    { symbol: 'SPEC', totalQty: 3000, avgCost: 10_000 }, // 30tr (30%) - mã đầu cơ yếu
  ];
  const marketPrices = { FPT: { price: 100_000 }, SPEC: { price: 10_000 } };
  const fundamentalsMap = {
    FPT: {
      sector: 'Công nghệ',
      valuation: { pe: 14, pb: 3.2, marginOfSafety: 15 },
      profitability: { roe: 24, roa: 12, netMargin: 15, grossMargin: 38 },
      health: { debtToEquity: 0.4, currentRatio: 1.8 },
      performance: { avgVol30d: 1_500_000, range52wPercent: 80 },
    },
    SPEC: {
      sector: 'Xây dựng',
      valuation: { pe: 45, pb: 3.5, marginOfSafety: -30 },
      profitability: { roe: 4, roa: 1.5, netMargin: 2, grossMargin: 8 },
      health: { debtToEquity: 2.8, currentRatio: 0.9 },
      performance: { avgVol30d: 50_000, range52wPercent: 20 },
    },
  };
  const financialsBySymbol = {
    FPT: { cagr: { epsCagr3Y: 20, revenueCagr3Y: 18 }, cashflowHealth: { latestFcf: 5000 } },
    SPEC: { cagr: { epsCagr3Y: -5, revenueCagr3Y: 2 }, cashflowHealth: { latestFcf: -200 } },
  };

  const res = computePortfolioPhilosophies({ portfolio, marketPrices, fundamentalsMap, financialsBySymbol });
  assert.equal(res.items[0].symbol, 'FPT');
  assert.equal(res.items[0].scores.buffett, 100);
  assert.equal(res.items[1].symbol, 'SPEC');
  assert.equal(res.items[1].scores.buffett, 0);
  assert.equal(res.summary.outlierStock.symbol, 'SPEC');
});

// === PHẦN I: CHUẨN BÌNH QUÂN GIA QUYỀN DI ĐỘNG (MOVING WEIGHTED AVERAGE CHUẨN CTCK) ===
test('16. Bán theo Giá trung bình (average) giữ nguyên chính xác giá vốn TB sau bán & bảo toàn 100% tổng vốn', () => {
  const buys = [
    { id: 'b1', symbol: 'VPB', quantity: 100, price: 13_100, totalCost: 1_310_000, costPerShare: 13_100, remainingQty: 100, date: '2026-01-01', feePct: 0 },
    { id: 'b2', symbol: 'VPB', quantity: 100, price: 12_750, totalCost: 1_275_000, costPerShare: 12_750, remainingQty: 100, date: '2026-01-05', feePct: 0 },
  ];
  const sells = [];

  // 1. Bán 100 cp theo 'average' (giá TB = 12,925đ)
  const s1 = matchSellOrder('VPB', 100, 14_000, buys, 0, 'average', 0, sells);
  assert.equal(s1.totalCost, 1_292_500);
  // Mô phỏng trừ remainingQty trong DB (FIFO trừ hết lô b1)
  buys[0].remainingQty -= 100;
  sells.push({ ...s1, id: 's1', symbol: 'VPB', quantity: 100, price: 14_000, date: '2026-01-10' });

  // Kiểm tra Dashboard portfolio & StockPerformance: giá TB còn lại PHẢI giữ nguyên 12,925đ (KHÔNG nhảy về 12,750đ!)
  const portAfter1 = computePortfolio(buys, sells)[0];
  assert.equal(portAfter1.totalQty, 100);
  assert.equal(portAfter1.totalCost, 1_292_500);
  assert.equal(portAfter1.avgCost, 12_925);
  assert.equal(portAfter1.costBasisMethod, 'average');

  const perfAfter1 = computeStockPerformance(buys, sells, [], { VPB: { price: 14_000 } }).stockList[0];
  assert.equal(perfAfter1.holdingCost, 1_292_500);
  assert.equal(perfAfter1.avgCost, 12_925);

  // 2. Mua thêm 100 cp giá 14,000đ -> Giá TB mới = (12,925 + 14,000) / 2 = 13,462.5đ
  buys.push({ id: 'b3', symbol: 'VPB', quantity: 100, price: 14_000, totalCost: 1_400_000, costPerShare: 14_000, remainingQty: 100, date: '2026-01-15', feePct: 0 });
  const portAfterBuy = computePortfolio(buys, sells)[0];
  assert.equal(portAfterBuy.totalQty, 200);
  assert.equal(portAfterBuy.totalCost, 2_692_500);
  assert.equal(portAfterBuy.avgCost, 13_462.5);

  // 3. Bán tiếp 100 cp theo 'average' -> dùng đúng giá TB 13,462.5đ & phần còn lại vẫn giữ nguyên 13,462.5đ
  const s2 = matchSellOrder('VPB', 100, 15_000, buys, 0, 'average', 0, sells);
  assert.equal(s2.totalCost, 1_346_250);
  buys[1].remainingQty -= 100;
  sells.push({ ...s2, id: 's2', symbol: 'VPB', quantity: 100, price: 15_000, date: '2026-01-20' });

  const portAfter2 = computePortfolio(buys, sells)[0];
  assert.equal(portAfter2.totalQty, 100);
  assert.equal(portAfter2.totalCost, 1_346_250);
  assert.equal(portAfter2.avgCost, 13_462.5);

  // 4. Bán nốt 100 cp cuối -> Tổng vốn bán 3 lần === Tổng vốn mua 3 lần (0đ sai số!)
  const s3 = matchSellOrder('VPB', 100, 15_000, buys, 0, 'average', 0, sells);
  assert.equal(s3.totalCost, 1_346_250);
  const totalBuyCost = buys.reduce((s, b) => s + b.totalCost, 0);
  const totalSellCost = s1.totalCost + s2.totalCost + s3.totalCost;
  assert.equal(totalSellCost, totalBuyCost);
});

// === PHẦN I: BENCHMARK VN-INDEX & VN30 + WIN RATE / PROFIT FACTOR / EXPECTANCY ===
test('17. computeBenchmarkComparison hỗ trợ VN-Index & VN30, tính Alpha, Beta, Tracking Error & tỷ lệ thắng TT', () => {
  const baseTs = Math.floor(new Date('2026-01-02T00:00:00Z').getTime() / 1000);
  const t = [];
  const vni = [1200];
  const vn30 = [1250];
  const fpt = [100_000];
  const vniMoves = [0.005, -0.003, 0.008, 0.004, -0.006, 0.007, 0.002, -0.004, 0.006, 0.005, 0.003, -0.002];
  const vn30Moves = [0.006, -0.002, 0.009, 0.003, -0.005, 0.008, 0.003, -0.003, 0.007, 0.006, 0.004, -0.001];
  const fptMoves = [0.012, -0.001, 0.015, 0.008, -0.004, 0.014, 0.005, -0.002, 0.011, 0.010, 0.008, 0.004];

  t.push(baseTs);
  for (let i = 0; i < vniMoves.length; i++) {
    t.push(baseTs + (i + 1) * 5 * 86400); // trải rộng qua nhiều tháng
    vni.push(+(vni[i] * (1 + vniMoves[i])).toFixed(2));
    vn30.push(+(vn30[i] * (1 + vn30Moves[i])).toFixed(2));
    fpt.push(Math.round(fpt[i] * (1 + fptMoves[i])));
  }

  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 1000, price: 100_000, totalCost: 100 * M, costPerShare: 100_000, remainingQty: 1000, date: '2026-01-02' },
  ];
  const portfolio = [{ symbol: 'FPT', totalQty: 1000, avgCost: 100_000, totalCost: 100 * M }];
  const marketPrices = { FPT: { price: fpt[fpt.length - 1] } };

  const resVni = computeBenchmarkComparison({
    buyOrders: buys,
    sellOrders: [],
    dividends: [],
    portfolio,
    marketPrices,
    vnindexData: { t, c: vni },
    vn30Data: { t, c: vn30 },
    symbolCandlesMap: { FPT: { t, c: fpt } },
    activeBenchmark: 'VNINDEX',
    timeframe: 'ALL',
  });

  assert.equal(resVni.summary.hasVn30, true);
  assert.equal(resVni.summary.hasRealSymbolPath, true);
  assert.equal(resVni.summary.activeBenchmark, 'VNINDEX');
  assert.ok(resVni.summary.alpha > 0);
  assert.ok(resVni.summary.trackingError > 0);
  assert.ok(resVni.summary.dailyWinRatePct > 50);
  assert.ok(resVni.summary.monthlyWinRatePct > 50);
  assert.ok(resVni.summary.vsVnindex && resVni.summary.vsVn30);
  assert.equal(resVni.timeline[0].vn30Return, 0);

  const resVn30 = computeBenchmarkComparison({
    buyOrders: buys,
    sellOrders: [],
    dividends: [],
    portfolio,
    marketPrices,
    vnindexData: { t, c: vni },
    vn30Data: { t, c: vn30 },
    symbolCandlesMap: { FPT: { t, c: fpt } },
    activeBenchmark: 'VN30',
    timeframe: 'ALL',
  });
  assert.equal(resVn30.summary.activeBenchmark, 'VN30');
  assert.equal(resVn30.summary.benchmarkReturn, resVni.summary.vn30Return);
  assert.equal(resVn30.summary.alpha, resVni.summary.vsVn30.excessReturn);
});

test('18. computeTradeExpectancyAnalytics tính đúng Win Rate, Profit Factor, Expectancy theo Chiến lược, Ngành và Tháng', () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', tags: ['Breakout'] },
    { id: 'b2', symbol: 'MBB', tags: ['Tích sản'] },
    { id: 'b3', symbol: 'HPG', tags: ['Breakout'] },
  ];
  const sells = [
    { id: 's1', symbol: 'FPT', totalCost: 100 * M, profitLoss: 20 * M, profitLossPct: 20, date: '2026-01-15', matchedLots: [{ buyOrderId: 'b1' }] },
    { id: 's2', symbol: 'HPG', totalCost: 50 * M, profitLoss: -5 * M, profitLossPct: -10, date: '2026-01-25', matchedLots: [{ buyOrderId: 'b3' }] },
    { id: 's3', symbol: 'MBB', totalCost: 100 * M, profitLoss: 10 * M, profitLossPct: 10, date: '2026-02-10', matchedLots: [{ buyOrderId: 'b2' }] },
    { id: 's4', symbol: 'FPT', totalCost: 100 * M, profitLoss: 15 * M, profitLossPct: 15, date: '2026-02-20', matchedLots: [{ buyOrderId: 'b1' }] },
  ];
  const fundamentalsMap = {
    FPT: { sector: 'Công nghệ' },
    HPG: { sector: 'Nguyên vật liệu' },
    MBB: { sector: 'Ngân hàng' },
  };

  const res = computeTradeExpectancyAnalytics({ buyOrders: buys, sellOrders: sells, fundamentalsMap });

  // Overall: 3 wins (+20, +10, +15 = +45tr), 1 loss (-5tr) => WinRate 75%, PF = 45/5 = 9.0, AvgWin = 15tr, AvgLoss = 5tr, Payoff = 3.0
  // Expectancy = 0.75 * 15tr - 0.25 * 5tr = 11.25 - 1.25 = 10tr/lệnh
  assert.equal(res.overall.totalTrades, 4);
  assert.equal(res.overall.winRate, 75);
  assert.equal(res.overall.profitFactor, 9);
  assert.equal(res.overall.payoffRatio, 3);
  assert.equal(res.overall.expectancyVnd, 10 * M);
  assert.equal(res.overall.maxWinStreak, 2);
  assert.equal(res.overall.maxLossStreak, 1);

  // Theo chiến lược: Breakout (3 lệnh: +20, -5, +15 => net +30tr, PF = 35/5 = 7.0, E = +10tr) & Tích sản (1 lệnh +10tr, PF = null ∞)
  const breakout = res.byStrategy.find(s => s.key === 'Breakout');
  const tichSan = res.byStrategy.find(s => s.key === 'Tích sản');
  assert.equal(breakout.totalTrades, 3);
  assert.equal(breakout.profitFactor, 7);
  assert.equal(breakout.expectancyVnd, 10 * M);
  assert.equal(tichSan.profitFactor, null);
  assert.equal(tichSan.expectancyVnd, 10 * M);

  // Theo ngành: 3 ngành khác nhau
  assert.equal(res.bySector.length, 3);
  const tech = res.bySector.find(s => s.key === 'Công nghệ');
  assert.equal(tech.winRate, 100);
  assert.equal(tech.netProfit, 35 * M);

  // Theo tháng: 2026-01 (+15tr, 2 lệnh, WR 50%) & 2026-02 (+25tr, 2 lệnh, WR 100%)
  assert.equal(res.byMonth.length, 2);
  assert.equal(res.byMonth[0].key, '2026-01');
  assert.equal(res.byMonth[0].winRate, 50);
  assert.equal(res.byMonth[0].profitFactor, 4);
  assert.equal(res.byMonth[1].key, '2026-02');
  assert.equal(res.byMonth[1].winRate, 100);
});

// === PHẦN J: ĐỐI CHIẾU CHU KỲ VĨ MÔ & RADAR MÙA BÁO CÁO TÀI CHÍNH ===
test('19. computeMacroPortfolioAlignment phân loại chuẩn tỷ trọng Thuận pha / Trung lập / Ngược pha theo 10 ngành GICS', () => {
  const portfolio = [
    { symbol: 'HPG', totalQty: 2000, avgCost: 25_000 }, // 50tr (50%) -> Materials (Overweight +3) => Thuận pha
    { symbol: 'VNM', totalQty: 500, avgCost: 60_000 },  // 30tr (30%) -> Consumer Staples (Neutral 0) => Trung lập
    { symbol: 'POW', totalQty: 1000, avgCost: 20_000 }, // 20tr (20%) -> Utilities (Underweight -1.5) => Ngược pha
  ];
  const marketPrices = { HPG: { price: 25_000 }, VNM: { price: 60_000 }, POW: { price: 20_000 } };
  const macroData = {
    regime: { phase: 'Expansion', titleVi: 'Mở Rộng Tăng Trưởng' },
    sectorRotation: [
      { gicsGroup: 'Materials', name: 'Nguyên Vật Liệu', netScore: 3, actionTag: 'Overweight', action: 'TẬP TRUNG MUA', rank: 1 },
      { gicsGroup: 'Energy', name: 'Năng Lượng', netScore: 2.5, actionTag: 'Overweight', action: 'TẬP TRUNG MUA', rank: 2 },
      { gicsGroup: 'Consumer Staples', name: 'Tiêu Dùng Thiết Yếu', netScore: 0, actionTag: 'Neutral', action: 'TRUNG LẬP', rank: 8 },
      { gicsGroup: 'Utilities', name: 'Tiện Ích', netScore: -1.5, actionTag: 'Underweight', action: 'THẬN TRỌNG', rank: 10 },
    ],
  };

  const res = computeMacroPortfolioAlignment({ portfolio, marketPrices, fundamentalsMap: {}, macroData });
  assert.equal(res.hasData, true);
  assert.equal(res.tailwindWeightPct, 50);
  assert.equal(res.neutralWeightPct, 30);
  assert.equal(res.headwindWeightPct, 20);
  assert.ok(res.alignmentScore > 60);
  assert.equal(res.missingTailwindSectors[0].gicsGroup, 'Energy');
});

test('20. computeEarningsSeasonRadar tính đúng YoY/QoQ Doanh thu, LNST CĐ mẹ, Biên LN & xếp hạng Bứt phá vs Suy giảm', () => {
  const portfolio = [
    { symbol: 'FPT', totalQty: 100, avgCost: 100_000 },
    { symbol: 'BAD', totalQty: 100, avgCost: 20_000 },
  ];
  const financialsMap = {
    FPT: {
      quarterly: [
        { period: '2025-Q2', revenue: 15000, grossProfit: 5500, netIncomeParent: 2000, netMargin: 13.3, cfo: 2400 },
        { period: '2026-Q1', revenue: 17000, grossProfit: 6500, netIncomeParent: 2400, netMargin: 14.1, cfo: 2500 },
        { period: '2026-Q2', revenue: 19500, grossProfit: 7800, netIncomeParent: 2800, netMargin: 14.4, cfo: 3080 },
      ],
    },
    BAD: {
      quarterly: [
        { period: '2025-Q2', revenue: 1000, grossProfit: 200, netIncomeParent: 100, netMargin: 10.0, cfo: 90 },
        { period: '2026-Q1', revenue: 900, grossProfit: 150, netIncomeParent: 80, netMargin: 8.9, cfo: 50 },
        { period: '2026-Q2', revenue: 800, grossProfit: 100, netIncomeParent: 60, netMargin: 7.5, cfo: -20 },
      ],
    },
  };

  const radar = computeEarningsSeasonRadar({ portfolio, financialsMap });
  assert.equal(radar.summary.coveredCount, 2);
  assert.equal(radar.summary.latestPeriod, '2026-Q2');
  assert.equal(radar.items[0].symbol, 'FPT');
  assert.equal(radar.items[0].revenueYoY, 30);
  assert.equal(radar.items[0].profitYoY, 40);
  assert.equal(radar.items[0].tier, 'breakout');
  assert.equal(radar.items[1].symbol, 'BAD');
  assert.equal(radar.items[1].profitYoY, -40);
  assert.equal(radar.items[1].tier, 'declining');
});

if (!process.exitCode) {
  console.log(`\n🎉 All ${passed} portfolio analytics tests passed!`);
}
