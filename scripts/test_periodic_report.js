import assert from 'node:assert/strict';
import {
  resolveReportPeriod,
  getAvailableReportYears,
  buildPeriodicReport,
  exportReportToMarkdown,
} from '../src/utils/periodicReportEngine.js';

// 1. Test period date resolution (Month / Quarter / Year)
const mPeriod = resolveReportPeriod({ periodType: 'month', year: 2026, month: 2 });
assert.equal(mPeriod.startDate, '2026-02-01');
assert.equal(mPeriod.endDate, '2026-02-28');
assert.equal(mPeriod.label, 'Tháng 2/2026');

const qPeriod = resolveReportPeriod({ periodType: 'quarter', year: 2026, quarter: 2 });
assert.equal(qPeriod.startDate, '2026-04-01');
assert.equal(qPeriod.endDate, '2026-06-30');
assert.equal(qPeriod.label, 'Quý 2/2026');

const yPeriod = resolveReportPeriod({ periodType: 'year', year: 2026 });
assert.equal(yPeriod.startDate, '2026-01-01');
assert.equal(yPeriod.endDate, '2026-12-31');
assert.equal(yPeriod.label, 'Năm 2026');

// 2. Test available years extraction
const sampleData = {
  buyOrders: [
    { id: 'b1', symbol: 'HPG', quantity: 1000, price: 25000, feePct: 0.15, totalCost: 25037500, date: '2026-01-10' },
    { id: 'b2', symbol: 'ACB', quantity: 1000, price: 24000, feePct: 0.15, totalCost: 24036000, date: '2025-11-15' },
  ],
  sellOrders: [
    { id: 's1', symbol: 'HPG', quantity: 500, price: 29000, feePct: 0.15, taxPct: 0.1, netRevenue: 14463750, costBasis: 12518750, profitLoss: 1945000, date: '2026-02-15' },
    { id: 's2', symbol: 'ACB', quantity: 200, price: 22000, feePct: 0.15, taxPct: 0.1, netRevenue: 4389000, costBasis: 4807200, profitLoss: -418200, date: '2026-02-20' },
  ],
  dividends: [
    { id: 'd1', symbol: 'ACB', type: 'CASH', netAmount: 950000, date: '2026-02-22' },
    { id: 'd2', symbol: 'HPG', type: 'CASH', netAmount: 500000, date: '2026-05-10' },
  ],
  portfolio: [
    { symbol: 'HPG', totalQty: 500, avgCost: 25000, totalCost: 12500000 },
    { symbol: 'ACB', totalQty: 800, avgCost: 24000, totalCost: 19200000 },
  ],
  marketPrices: {
    HPG: { price: 30000 },
    ACB: { price: 26000 },
  },
  cashBalance: 50000000,
};

const years = getAvailableReportYears(sampleData);
assert.ok(years.includes(2026) && years.includes(2025));

// 3. Test Monthly report (Feb 2026: 2 sells, 1 cash dividend, 0 buys)
const febReport = buildPeriodicReport({
  ...sampleData,
  periodType: 'month',
  year: 2026,
  month: 2,
});
assert.equal(febReport.activity.buyCount, 0);
assert.equal(febReport.activity.sellCount, 2);
assert.equal(febReport.activity.dividendCount, 1);
assert.equal(febReport.activity.cashDividends, 950000);
assert.equal(febReport.performance.realizedPL, 1945000 - 418200);
assert.equal(febReport.performance.totalRealizedIncome, 1945000 - 418200 + 950000);
assert.equal(febReport.performance.winRatePct, 50);
assert.equal(febReport.timeline.length, 3);

// 4. Test cost-basis weight allocation sums to 100% (ignoring cashBalance!)
const totalWeight = febReport.snapshot.holdings.reduce((s, h) => s + h.weightPct, 0);
assert.ok(Math.abs(totalWeight - 100) < 0.01, `Expected cost-basis weights to sum to 100, got ${totalWeight}`);
assert.equal(febReport.snapshot.holdings[0].symbol, 'ACB'); // 19.2M > 12.5M

// 5. Test Quarterly report (Q1 2026 includes Jan buy + Feb sells + Feb dividend, excludes May dividend)
const q1Report = buildPeriodicReport({
  ...sampleData,
  periodType: 'quarter',
  year: 2026,
  quarter: 1,
});
assert.equal(q1Report.activity.buyCount, 1);
assert.equal(q1Report.activity.sellCount, 2);
assert.equal(q1Report.activity.dividendCount, 1);

// 6. Test Annual report (2026 includes both dividends)
const y2026Report = buildPeriodicReport({
  ...sampleData,
  periodType: 'year',
  year: 2026,
});
assert.equal(y2026Report.activity.dividendCount, 2);
assert.equal(y2026Report.activity.cashDividends, 1450000);

// 7. Test Markdown export with Privacy Mode (hideAmounts = true)
const mdHidden = exportReportToMarkdown(febReport, { hideAmounts: true, userNote: 'Giữ kỷ luật chốt lời' });
assert.ok(mdHidden.includes('••••••đ'));
assert.ok(!mdHidden.includes('1.945.000'));
assert.ok(mdHidden.includes('Giữ kỷ luật chốt lời'));

console.log('✅ test_periodic_report.js passed all assertions!');
