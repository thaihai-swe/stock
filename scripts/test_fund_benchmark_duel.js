import assert from 'node:assert/strict';
import {
  normalizeDnseCandles,
  computeBenchmarkStatsFromSeries,
  computeSavingsBenchmarkStats,
  buildFundBenchmarkDuel,
} from '../src/utils/fundBenchmarkDuelEngine.js';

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

function makeCandles(startIso, prices) {
  const startMs = new Date(startIso).getTime();
  const t = [];
  const c = [];
  prices.forEach((p, idx) => {
    t.push(Math.floor((startMs + idx * 30 * 86400 * 1000) / 1000));
    c.push(p);
  });
  return { t, c };
}

test('1. normalizeDnseCandles chuẩn hóa & sắp xếp nến DNSE tăng dần', () => {
  const raw = {
    t: [1735689600, 1738368000, 1740787200],
    c: [20000, 21000, 22000],
  };
  const series = normalizeDnseCandles(raw);
  assert.equal(series.length, 3);
  assert.equal(series[0].date, '2025-01-01');
  assert.equal(series[2].close, 22000);
});

test('2. computeBenchmarkStatsFromSeries tính đúng Lợi nhuận, Max Drawdown & Giá trị 100tr', () => {
  const series = [
    { date: '2025-01-01', close: 100 },
    { date: '2025-04-01', close: 120 }, // đỉnh
    { date: '2025-07-01', close: 96 },  // giảm -20% từ đỉnh 120
    { date: '2026-01-01', close: 130 }, // tổng +30%
  ];
  const stats = computeBenchmarkStatsFromSeries(series, '2025-01-01', '2026-01-01', 5.5);
  assert.equal(stats.totalReturnPct, 30);
  assert.equal(stats.maxDrawdownPct, -20);
  assert.equal(stats.value100m, 130_000_000);
  assert.ok(stats.volatilityPct > 0);
});

test('3. computeSavingsBenchmarkStats tính lãi kép 1 năm chuẩn 5.5%', () => {
  const sav = computeSavingsBenchmarkStats(['2025-01-01', '2026-01-01'], 5.5);
  assert.ok(sav.totalReturnPct >= 5.4 && sav.totalReturnPct <= 5.6);
  assert.equal(sav.maxDrawdownPct, 0);
  assert.equal(sav.volatilityPct, 0);
});

test('4. buildFundBenchmarkDuel xếp hạng Leaderboard, tính Alpha & Verdict CHAMPION chính xác', () => {
  const portfolioSeries = [
    { date: '2025-01-01', portfolio: 100_000_000 },
    { date: '2025-06-01', portfolio: 118_000_000 },
    { date: '2026-01-01', portfolio: 135_000_000 }, // +35%
  ];

  const benchmarkCandlesMap = {
    E1VFVN30: makeCandles('2025-01-01', [20000, 21000, 22000, 23000, 24000]), // +20%
    FUEVFVND: makeCandles('2025-01-01', [30000, 32000, 34000, 36000, 37500]), // +25%
    FUESSVFL: makeCandles('2025-01-01', [18000, 18500, 19000, 20000, 20700]), // +15%
    VNINDEX:  makeCandles('2025-01-01', [1200,  1230,  1260,  1290,  1320]),  // +10%
  };

  const duel = buildFundBenchmarkDuel({
    portfolioSeries,
    portfolioKpis: { twrPct: 35, maxDrawdownPct: -8.5, volatilityPct: 16.2, sharpeRatio: 1.8 },
    benchmarkCandlesMap,
    savingsRatePct: 5.5,
  });

  assert.equal(duel.leaderboard.length, 6); // Portfolio + 3 ETFs + VNINDEX + SAVINGS
  assert.equal(duel.leaderboard[0].id, 'PORTFOLIO');
  assert.equal(duel.leaderboard[0].rank, 1);
  assert.equal(duel.verdict.code, 'CHAMPION');

  const vn30 = duel.benchmarks.find(b => b.id === 'E1VFVN30');
  assert.equal(vn30.totalReturnPct, 20);
  assert.equal(vn30.alphaVsPortfolio, 15); // 35% - 20% = +15%
  assert.equal(vn30.diff100mVnd, 15_000_000);
  assert.ok(duel.chartData.length >= 3);
});

test('5. buildFundBenchmarkDuel gắn cờ UNDERPERFORM_SAVINGS khi danh mục thua cả Tiết kiệm 12T', () => {
  const portfolioSeries = [
    { date: '2025-01-01', portfolio: 100_000_000 },
    { date: '2026-01-01', portfolio: 96_000_000 }, // -4%
  ];
  const duel = buildFundBenchmarkDuel({
    portfolioSeries,
    benchmarkCandlesMap: {
      E1VFVN30: makeCandles('2025-01-01', [20000, 22000]), // +10%
    },
    savingsRatePct: 5.5,
  });

  assert.equal(duel.verdict.code, 'UNDERPERFORM_SAVINGS');
  assert.equal(duel.leaderboard[duel.leaderboard.length - 1].id, 'PORTFOLIO');
});

console.log(`\n🎉 Hoàn thành test Fund Benchmark Duel: ${passed} test cases PASS.`);
