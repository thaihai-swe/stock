import assert from 'node:assert/strict';
import {
  computeStockPerformance,
  computeSymbolCapitalMetrics,
  CAPITAL_MODES,
} from '../src/utils/stockAnalytics.js';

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

// 1. Ví dụ cốt lõi của người dùng: Đảo hàng cơ bản
test('1. Đảo hàng cơ bản: Mua 10tr -> Bán 11tr -> Mua 10tr -> Bán 12tr => Vốn 10tr, ROI 30%', () => {
  const buys = [
    { id: 'b1', symbol: 'FPT', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-10' },
    { id: 'b2', symbol: 'FPT', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-02-10' },
  ];
  const sells = [
    { id: 's1', symbol: 'FPT', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-01-20', matchedLots: [{ buyOrderId: 'b1', buyDate: '2026-01-10' }] },
    { id: 's2', symbol: 'FPT', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-02-20', matchedLots: [{ buyOrderId: 'b2', buyDate: '2026-02-10' }] },
  ];

  const res = computeStockPerformance(buys, sells, [], {});
  const fpt = res.stockList[0];

  assert.equal(fpt.cumulativePL, 3 * M);
  assert.equal(fpt.peakNetCapital, 10 * M);
  assert.equal(fpt.peakActiveCost, 10 * M);
  assert.equal(fpt.totalBuyVolume, 20 * M);
  assert.equal(fpt.capitalTurnover, 2);
  assert.equal(fpt.roundTrips, 2);
  assert.equal(fpt.roiPct, 30);
  assert.equal(fpt.roiByPeakNet, 30);
  assert.equal(fpt.roiByPeakActive, 30);
  assert.equal(fpt.roiByGrossBuy, 15);
});

// 2. Đảo hàng + tái đầu tư cả tiền lãi (Lãi kép)
test('2. Lãi kép: Mua 10tr -> Bán 12tr -> Mua 12tr -> Bán 14.4tr => Peak Net 10tr (+44%), Peak Active 12tr (+36.67%)', () => {
  const buys = [
    { id: 'b1', symbol: 'MBB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-05' },
    { id: 'b2', symbol: 'MBB', quantity: 1000, price: 12_000, totalCost: 12 * M, costPerShare: 12_000, remainingQty: 0, date: '2026-02-05' },
  ];
  const sells = [
    { id: 's1', symbol: 'MBB', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-01-20', matchedLots: [{ buyDate: '2026-01-05' }] },
    { id: 's2', symbol: 'MBB', quantity: 1000, price: 14_400, netRevenue: 14.4 * M, totalCost: 12 * M, profitLoss: 2.4 * M, date: '2026-02-20', matchedLots: [{ buyDate: '2026-02-05' }] },
  ];

  const res = computeStockPerformance(buys, sells, [], {});
  const mbb = res.stockList[0];

  assert.equal(mbb.cumulativePL, 4.4 * M);
  assert.equal(mbb.peakNetCapital, 10 * M);
  assert.equal(mbb.peakActiveCost, 12 * M);
  assert.equal(mbb.totalBuyVolume, 22 * M);
  assert.equal(mbb.roiByPeakNet, 44);
  assert.equal(mbb.roiByPeakActive, 36.67);
  assert.equal(mbb.roiByGrossBuy, 20);
  assert.equal(mbb.roiPct, 44);
});

// 3. Đảo hàng + nạp thêm vốn mới
test('3. Nạp thêm vốn: Mua 10tr -> Bán 11tr -> Mua 15tr -> Bán 18tr => Peak Net 14tr (+28.57%), Peak Active 15tr (+26.67%)', () => {
  const buys = [
    { id: 'b1', symbol: 'HPG', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-05' },
    { id: 'b2', symbol: 'HPG', quantity: 1500, price: 10_000, totalCost: 15 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-02-05' },
  ];
  const sells = [
    { id: 's1', symbol: 'HPG', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-01-20', matchedLots: [{ buyDate: '2026-01-05' }] },
    { id: 's2', symbol: 'HPG', quantity: 1500, price: 12_000, netRevenue: 18 * M, totalCost: 15 * M, profitLoss: 3 * M, date: '2026-02-20', matchedLots: [{ buyDate: '2026-02-05' }] },
  ];

  const res = computeStockPerformance(buys, sells, [], {});
  const hpg = res.stockList[0];

  assert.equal(hpg.cumulativePL, 4 * M);
  assert.equal(hpg.peakNetCapital, 14 * M);
  assert.equal(hpg.peakActiveCost, 15 * M);
  assert.equal(hpg.roiByPeakNet, 28.57);
  assert.equal(hpg.roiByPeakActive, 26.67);
});

// 4. Cắt lỗ rồi nạp bù tiền túi mua lại
test('4. Cắt lỗ nạp bù: Mua 10tr -> Bán 8tr (-2tr) -> Mua 10tr -> Bán 13tr (+3tr) => Peak Net 12tr (+8.33%), Peak Active 10tr (+10%)', () => {
  const buys = [
    { id: 'b1', symbol: 'SSI', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-05' },
    { id: 'b2', symbol: 'SSI', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-02-05' },
  ];
  const sells = [
    { id: 's1', symbol: 'SSI', quantity: 1000, price: 8_000, netRevenue: 8 * M, totalCost: 10 * M, profitLoss: -2 * M, date: '2026-01-20', matchedLots: [{ buyDate: '2026-01-05' }] },
    { id: 's2', symbol: 'SSI', quantity: 1000, price: 13_000, netRevenue: 13 * M, totalCost: 10 * M, profitLoss: 3 * M, date: '2026-02-20', matchedLots: [{ buyDate: '2026-02-05' }] },
  ];

  const res = computeStockPerformance(buys, sells, [], {});
  const ssi = res.stockList[0];

  assert.equal(ssi.cumulativePL, 1 * M);
  assert.equal(ssi.peakNetCapital, 12 * M);
  assert.equal(ssi.peakActiveCost, 10 * M);
  assert.equal(ssi.roiByPeakNet, 8.33);
  assert.equal(ssi.roiByPeakActive, 10);
});

// 5. DCA mua nhiều lần, chưa bán
test('5. DCA chưa bán: Mua 10tr + Mua 10tr, giá TT 24tr => Peak Net = Peak Active = Total Buy = 20tr, ROI +20%', () => {
  const buys = [
    { id: 'b1', symbol: 'VNM', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 1000, date: '2026-01-05' },
    { id: 'b2', symbol: 'VNM', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 1000, date: '2026-02-05' },
  ];

  const res = computeStockPerformance(buys, [], [], { VNM: { price: 12_000 } });
  const vnm = res.stockList[0];

  assert.equal(vnm.cumulativePL, 4 * M);
  assert.equal(vnm.peakNetCapital, 20 * M);
  assert.equal(vnm.peakActiveCost, 20 * M);
  assert.equal(vnm.totalBuyVolume, 20 * M);
  assert.equal(vnm.capitalTurnover, 1);
  assert.equal(vnm.roiPct, 20);
});

// 6. Lướt T0 cùng ngày (bán hàng cũ & mua lại cùng ngày)
test('6. Lướt T0 cùng ngày: Ngày 1 mua 10tr; Ngày 5 bán lô cũ 11tr & mua lại 10tr cùng ngày => Peak Net 10tr', () => {
  const buys = [
    { id: 'b1', symbol: 'MWG', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-01' },
    { id: 'b2', symbol: 'MWG', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 1000, date: '2026-01-05' },
  ];
  const sells = [
    { id: 's1', symbol: 'MWG', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-01-05', matchedLots: [{ buyOrderId: 'b1', buyDate: '2026-01-01' }] },
  ];

  const res = computeStockPerformance(buys, sells, [], { MWG: { price: 10_000 } });
  const mwg = res.stockList[0];

  assert.equal(mwg.peakNetCapital, 10 * M);
  assert.equal(mwg.peakActiveCost, 10 * M);
  assert.equal(mwg.totalBuyVolume, 20 * M);
  assert.equal(mwg.capitalTurnover, 2);
  assert.equal(mwg.roiPct, 10);
});

// 7. Mua & bán cùng ngày đầu tiên (chưa từng giữ trước đó)
test('7. Mua và bán cùng ngày đầu tiên => Không bị về 0, Peak Net = 10tr, ROI = +10%', () => {
  const buys = [
    { id: 'b1', symbol: 'TCB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-03-01' },
  ];
  const sells = [
    { id: 's1', symbol: 'TCB', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-03-01', matchedLots: [{ buyOrderId: 'b1', buyDate: '2026-03-01' }] },
  ];

  const res = computeStockPerformance(buys, sells, [], {});
  const tcb = res.stockList[0];

  assert.equal(tcb.peakNetCapital, 10 * M);
  assert.equal(tcb.peakActiveCost, 10 * M);
  assert.equal(tcb.roiPct, 10);
});

// 8. Tái đầu tư cổ tức tiền mặt
test('8. Tái đầu tư cổ tức tiền mặt: Mua 10tr -> Cổ tức 1tr -> Mua thêm 1tr => Peak Net 10tr, Peak Active 11tr', () => {
  const buys = [
    { id: 'b1', symbol: 'REE', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 1000, date: '2026-01-01' },
    { id: 'b2', symbol: 'REE', quantity: 100, price: 10_000, totalCost: 1 * M, costPerShare: 10_000, remainingQty: 100, date: '2026-02-01' },
  ];
  const divs = [
    { id: 'd1', symbol: 'REE', type: 'CASH', netAmount: 1 * M, date: '2026-01-20' },
  ];

  const res = computeStockPerformance(buys, [], divs, { REE: { price: 10_000 } });
  const ree = res.stockList[0];

  assert.equal(ree.cumulativePL, 1 * M);
  assert.equal(ree.peakNetCapital, 10 * M);
  assert.equal(ree.peakActiveCost, 11 * M);
  assert.equal(ree.roiByPeakNet, 10);
  assert.equal(ree.roiByPeakActive, 9.09);
});

// 9. Lọc chu kỳ thời gian với vị thế mở đầu kỳ (Opening Cost Basis)
test('9. Lọc chu kỳ YTD: Mua 10tr từ năm 2025, năm 2026 bán 11tr -> mua lại 10tr -> bán 12tr => Vốn đầu kỳ 10tr, Peak 10tr, ROI +30%', () => {
  const buys = [
    { id: 'b1', symbol: 'VCB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2025-11-15' },
    { id: 'b2', symbol: 'VCB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-03-10' },
  ];
  const sells = [
    { id: 's1', symbol: 'VCB', quantity: 1000, price: 11_000, netRevenue: 11 * M, totalCost: 10 * M, profitLoss: 1 * M, date: '2026-02-10', matchedLots: [{ buyDate: '2025-11-15' }] },
    { id: 's2', symbol: 'VCB', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-04-10', matchedLots: [{ buyDate: '2026-03-10' }] },
  ];

  const res = computeStockPerformance(buys, sells, [], {}, { startDate: '2026-01-01', endDate: '2026-12-31' });
  const vcb = res.stockList[0];

  assert.equal(vcb.openingCostBasis, 10 * M);
  assert.equal(vcb.peakNetCapital, 10 * M);
  assert.equal(vcb.totalBuyVolume, 20 * M);
  assert.equal(vcb.capitalTurnover, 2);
  assert.equal(vcb.cumulativePL, 3 * M);
  assert.equal(vcb.roiPct, 30);
});

// 10. Chuyển đổi capitalMode
test('10. Chuyển đổi capitalMode (peak_net / peak_active / gross_buy)', () => {
  const buys = [
    { id: 'b1', symbol: 'ACB', quantity: 1000, price: 10_000, totalCost: 10 * M, costPerShare: 10_000, remainingQty: 0, date: '2026-01-05' },
    { id: 'b2', symbol: 'ACB', quantity: 1000, price: 12_000, totalCost: 12 * M, costPerShare: 12_000, remainingQty: 0, date: '2026-02-05' },
  ];
  const sells = [
    { id: 's1', symbol: 'ACB', quantity: 1000, price: 12_000, netRevenue: 12 * M, totalCost: 10 * M, profitLoss: 2 * M, date: '2026-01-20', matchedLots: [{ buyDate: '2026-01-05' }] },
    { id: 's2', symbol: 'ACB', quantity: 1000, price: 14_400, netRevenue: 14.4 * M, totalCost: 12 * M, profitLoss: 2.4 * M, date: '2026-02-20', matchedLots: [{ buyDate: '2026-02-05' }] },
  ];

  const rNet = computeStockPerformance(buys, sells, [], {}, { capitalMode: CAPITAL_MODES.PEAK_NET }).stockList[0];
  const rActive = computeStockPerformance(buys, sells, [], {}, { capitalMode: CAPITAL_MODES.PEAK_ACTIVE }).stockList[0];
  const rGross = computeStockPerformance(buys, sells, [], {}, { capitalMode: CAPITAL_MODES.GROSS_BUY }).stockList[0];

  assert.equal(rNet.totalInvested, 10 * M);
  assert.equal(rNet.roiPct, 44);
  assert.equal(rActive.totalInvested, 12 * M);
  assert.equal(rActive.roiPct, 36.67);
  assert.equal(rGross.totalInvested, 22 * M);
  assert.equal(rGross.roiPct, 20);
});

// 11. Sanity check direct computeSymbolCapitalMetrics với dữ liệu rỗng / thiếu lệnh mua
test('11. Fallback an toàn khi thiếu lệnh mua (chỉ có lệnh bán)', () => {
  const metrics = computeSymbolCapitalMetrics({
    allBuys: [],
    allSells: [{ symbol: 'GEX', quantity: 1000, price: 22_000, netRevenue: 22 * M, totalCost: 20 * M, profitLoss: 2 * M, date: '2026-03-01' }],
    allDivs: [],
  });
  assert.equal(metrics.peakNetCapital, 20 * M);
  assert.equal(metrics.peakActiveCost, 20 * M);
  assert.equal(metrics.totalBuyVolume, 20 * M);
});

if (!process.exitCode) {
  console.log(`\n🎉 All ${passed} capital & ROI analytics tests passed!`);
}
