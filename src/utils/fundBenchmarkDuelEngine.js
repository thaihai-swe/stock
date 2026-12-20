/**
 * Động Cơ Đấu Trường So Sánh Với Quỹ Mở & ETF Việt Nam (Fund Benchmark Duel Engine)
 * - Tính toán hiệu suất, CAGR, Volatility, Max Drawdown, Sharpe Ratio & chuỗi tăng trưởng 100 triệu VNĐ
 *   từ dữ liệu nến lịch sử thật (DNSE OHLC) cho các quỹ ETF niêm yết tại Việt Nam.
 */

export const VN_FUND_BENCHMARKS = [
  {
    id: 'E1VFVN30',
    symbol: 'E1VFVN30',
    name: 'ETF DCVFMVN30',
    shortName: 'ETF VN30',
    category: 'ETF Blue-chips',
    color: '#10b981', // emerald-500
    expenseRatioPct: 0.65,
    description: 'Quỹ ETF lớn nhất VN, mô phỏng rổ 30 cổ phiếu đầu ngành VN30.',
    source: 'dnse_stock',
  },
  {
    id: 'FUEVFVND',
    symbol: 'FUEVFVND',
    name: 'ETF DCVFMVN Diamond',
    shortName: 'ETF Diamond',
    category: 'ETF Hết Room Ngoại',
    color: '#f59e0b', // amber-500
    expenseRatioPct: 0.80,
    description: 'Rổ cổ phiếu Kim Cương kín room ngoại (FPT, MWG, PNJ, ACB, MBB, TCB...).',
    source: 'dnse_stock',
  },
  {
    id: 'FUESSVFL',
    symbol: 'FUESSVFL',
    name: 'ETF SSIAM VNFIN Lead',
    shortName: 'ETF VNFIN Lead',
    category: 'ETF Tài Chính',
    color: '#8b5cf6', // violet-500
    expenseRatioPct: 0.65,
    description: 'Rổ cổ phiếu dẫn dắt ngành Ngân hàng & Chứng khoán Việt Nam.',
    source: 'dnse_stock',
  },
  {
    id: 'VNINDEX',
    symbol: 'VNINDEX',
    name: 'Chỉ Số VN-Index',
    shortName: 'VN-Index',
    category: 'Thị Trường Chung',
    color: '#64748b', // slate-500
    expenseRatioPct: 0,
    description: 'Chỉ số đại diện toàn bộ sàn HOSE (không tính cổ tức tiền mặt).',
    source: 'dnse_index',
  },
  {
    id: 'SAVINGS',
    symbol: 'SAVINGS',
    name: 'Tiết Kiệm NH 12T',
    shortName: 'Tiết Kiệm 12T',
    category: 'Phi Rủi Ro',
    color: '#06b6d4', // cyan-500
    expenseRatioPct: 0,
    description: 'Lãi suất tiền gửi tiết kiệm kỳ hạn 12 tháng bình quân các NHTM.',
    source: 'fixed_rate',
  },
];

function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

function toIsoDate(tsSec) {
  const d = new Date(Number(tsSec) * 1000);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Chuẩn hóa dữ liệu nến DNSE ({ t: [...], c: [...] }) thành mảng [{ date, close }] tăng dần.
 */
export function normalizeDnseCandles(candles) {
  if (!candles || !Array.isArray(candles.t) || !Array.isArray(candles.c)) return [];
  const len = Math.min(candles.t.length, candles.c.length);
  const map = new Map();
  for (let i = 0; i < len; i += 1) {
    const close = Number(candles.c[i]);
    const date = toIsoDate(candles.t[i]);
    if (date && Number.isFinite(close) && close > 0) {
      map.set(date, close);
    }
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, close]) => ({ date, close }));
}

/**
 * Tính các chỉ số rủi ro & hiệu suất của 1 benchmark từ chuỗi giá [{ date, close }]
 * trong khoảng [startDate, endDate].
 */
export function computeBenchmarkStatsFromSeries(series, startDate = '', endDate = '', riskFreeRatePct = 5.5) {
  if (!Array.isArray(series) || series.length < 2) {
    return null;
  }

  let filtered = series;
  if (startDate) {
    filtered = filtered.filter(p => p.date >= startDate);
  }
  if (endDate) {
    filtered = filtered.filter(p => p.date <= endDate);
  }
  if (filtered.length < 2) {
    // Fallback nhẹ nếu cửa sổ quá hẹp
    filtered = series.slice(-2);
  }

  const first = filtered[0];
  const last = filtered[filtered.length - 1];
  const startPrice = first.close;
  const endPrice = last.close;
  if (startPrice <= 0) return null;

  const totalReturnPct = ((endPrice - startPrice) / startPrice) * 100;

  // Số ngày lịch giữa điểm đầu & điểm cuối
  const days = Math.max(
    1,
    Math.round((new Date(last.date).getTime() - new Date(first.date).getTime()) / 86400000)
  );
  const years = days / 365.25;
  const annualizedReturnPct = years >= 0.15
    ? (Math.pow(endPrice / startPrice, 1 / years) - 1) * 100
    : totalReturnPct;

  // Daily returns -> Volatility & Max Drawdown
  const dailyReturns = [];
  let peak = startPrice;
  let maxDrawdownPct = 0;

  const growthSeries = [];
  for (let i = 0; i < filtered.length; i += 1) {
    const cur = filtered[i];
    if (cur.close > peak) peak = cur.close;
    const dd = peak > 0 ? ((cur.close - peak) / peak) * 100 : 0;
    if (dd < maxDrawdownPct) maxDrawdownPct = dd;

    if (i > 0 && filtered[i - 1].close > 0) {
      dailyReturns.push((cur.close - filtered[i - 1].close) / filtered[i - 1].close);
    }

    growthSeries.push({
      date: cur.date,
      value100m: Math.round((cur.close / startPrice) * 100_000_000),
      returnPct: round2(((cur.close - startPrice) / startPrice) * 100),
    });
  }

  let volatilityPct = 0;
  if (dailyReturns.length >= 2) {
    const mean = dailyReturns.reduce((s, r) => s + r, 0) / dailyReturns.length;
    const variance = dailyReturns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (dailyReturns.length - 1);
    volatilityPct = Math.sqrt(variance) * Math.sqrt(252) * 100;
  }

  const sharpeRatio = volatilityPct > 0.1
    ? (annualizedReturnPct - riskFreeRatePct) / volatilityPct
    : 0;

  return {
    startDate: first.date,
    endDate: last.date,
    days,
    totalReturnPct: round2(totalReturnPct),
    annualizedReturnPct: round2(annualizedReturnPct),
    volatilityPct: round2(volatilityPct),
    maxDrawdownPct: round2(maxDrawdownPct),
    sharpeRatio: round2(sharpeRatio),
    value100m: Math.round(100_000_000 * (1 + totalReturnPct / 100)),
    growthSeries,
  };
}

/**
 * Tạo chuỗi tăng trưởng chuẩn cho kênh Tiết Kiệm Ngân Hàng (lãi kép đều theo ngày).
 */
export function computeSavingsBenchmarkStats(dates = [], annualRatePct = 5.5) {
  if (!Array.isArray(dates) || dates.length < 2) {
    return {
      totalReturnPct: round2(annualRatePct),
      annualizedReturnPct: round2(annualRatePct),
      volatilityPct: 0,
      maxDrawdownPct: 0,
      sharpeRatio: 0,
      value100m: Math.round(100_000_000 * (1 + annualRatePct / 100)),
      growthSeries: [],
    };
  }

  const startMs = new Date(dates[0]).getTime();
  const rate = annualRatePct / 100;
  const growthSeries = dates.map(d => {
    const elapsedDays = Math.max(0, (new Date(d).getTime() - startMs) / 86400000);
    const factor = Math.pow(1 + rate, elapsedDays / 365.25);
    return {
      date: d,
      value100m: Math.round(100_000_000 * factor),
      returnPct: round2((factor - 1) * 100),
    };
  });

  const lastPoint = growthSeries[growthSeries.length - 1];
  return {
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    totalReturnPct: lastPoint.returnPct,
    annualizedReturnPct: round2(annualRatePct),
    volatilityPct: 0,
    maxDrawdownPct: 0,
    sharpeRatio: 0,
    value100m: lastPoint.value100m,
    growthSeries,
  };
}

/**
 * Xây dựng dữ liệu hoàn chỉnh cho Đấu Trường So Sánh Với Quỹ Mở & ETF Việt Nam:
 * - Ghép chuỗi tăng trưởng 100tr VNĐ của Danh mục + các Quỹ ETF + VN-Index + Tiết kiệm
 * - Xếp hạng Leaderboard theo lợi nhuận
 * - Tính Alpha & Chênh lệch tiền thật trên 100 triệu + Verdict tổng hợp
 */
export function buildFundBenchmarkDuel({
  portfolioSeries = [],
  portfolioKpis = {},
  benchmarkCandlesMap = {},
  savingsRatePct = 5.5,
  startDate = '',
  endDate = '',
} = {}) {
  // 1. Xác định khung ngày tham chiếu từ portfolioSeries hoặc VNINDEX
  const normalizedPort = (portfolioSeries || [])
    .filter(p => p && p.date && Number.isFinite(Number(p.portfolio ?? p.value100m)))
    .map(p => ({
      date: String(p.date).slice(0, 10),
      value100m: Math.round(Number(p.portfolio ?? p.value100m)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const effectiveStart = startDate || (normalizedPort[0]?.date || '');
  const effectiveEnd = endDate || (normalizedPort[normalizedPort.length - 1]?.date || '');

  // Chuẩn hóa lại điểm đầu portfolio về đúng 100tr để so sánh công bằng trên cửa sổ được chọn
  const slicedPort = normalizedPort.filter(p =>
    (!effectiveStart || p.date >= effectiveStart) && (!effectiveEnd || p.date <= effectiveEnd)
  );
  const portBase = slicedPort[0]?.value100m || 100_000_000;
  const rebasedPortSeries = slicedPort.map(p => ({
    date: p.date,
    value100m: portBase > 0 ? Math.round((p.value100m / portBase) * 100_000_000) : 100_000_000,
  }));

  const portTotalReturnPct = rebasedPortSeries.length >= 2
    ? round2(((rebasedPortSeries[rebasedPortSeries.length - 1].value100m - 100_000_000) / 100_000_000) * 100)
    : round2(portfolioKpis.twrPct ?? portfolioKpis.totalReturnPct ?? 0);

  const portfolioEntry = {
    id: 'PORTFOLIO',
    symbol: 'PORTFOLIO',
    name: 'Danh Mục Của Bạn',
    shortName: 'Danh Mục Bạn',
    category: 'Tự Đầu Tư',
    color: '#4f46e5', // indigo-600
    isPortfolio: true,
    totalReturnPct: portTotalReturnPct,
    annualizedReturnPct: round2(portfolioKpis.xirrPct ?? portfolioKpis.cagrPct ?? portTotalReturnPct),
    volatilityPct: round2(portfolioKpis.volatilityPct ?? 0),
    maxDrawdownPct: round2(portfolioKpis.maxDrawdownPct ?? 0),
    sharpeRatio: round2(portfolioKpis.sharpeRatio ?? 0),
    value100m: Math.round(100_000_000 * (1 + portTotalReturnPct / 100)),
    alphaVsPortfolio: 0,
    diff100mVnd: 0,
    growthSeries: rebasedPortSeries,
  };

  // 2. Tính hiệu suất từng Benchmark từ nến DNSE
  const benchmarkEntries = [];
  const allDatesSet = new Set(rebasedPortSeries.map(p => p.date));

  for (const bm of VN_FUND_BENCHMARKS) {
    if (bm.source === 'fixed_rate') continue;
    const rawCandles = benchmarkCandlesMap[bm.id];
    const series = normalizeDnseCandles(rawCandles);
    const stats = computeBenchmarkStatsFromSeries(series, effectiveStart, effectiveEnd, savingsRatePct);
    if (!stats) continue;

    stats.growthSeries.forEach(pt => allDatesSet.add(pt.date));
    const alpha = round2(portfolioEntry.totalReturnPct - stats.totalReturnPct);
    const diff100mVnd = portfolioEntry.value100m - stats.value100m;

    benchmarkEntries.push({
      ...bm,
      isPortfolio: false,
      ...stats,
      alphaVsPortfolio: alpha, // Dương = Danh mục bạn thắng benchmark này
      diff100mVnd,
    });
  }

  // 3. Kênh Tiết kiệm 12T trên cùng trục ngày
  const sortedDates = Array.from(allDatesSet).sort();
  const savingsDef = VN_FUND_BENCHMARKS.find(b => b.id === 'SAVINGS');
  if (savingsDef) {
    const savStats = computeSavingsBenchmarkStats(sortedDates, savingsRatePct);
    const alpha = round2(portfolioEntry.totalReturnPct - savStats.totalReturnPct);
    benchmarkEntries.push({
      ...savingsDef,
      isPortfolio: false,
      ...savStats,
      alphaVsPortfolio: alpha,
      diff100mVnd: portfolioEntry.value100m - savStats.value100m,
    });
  }

  // 4. Bảng xếp hạng Leaderboard (sắp xếp theo totalReturnPct giảm dần)
  const leaderboard = [portfolioEntry, ...benchmarkEntries]
    .sort((a, b) => b.totalReturnPct - a.totalReturnPct)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const portfolioRank = leaderboard.find(i => i.isPortfolio)?.rank || 1;

  // 5. Hợp nhất dữ liệu biểu đồ đa tuyến (forward-fill giá trị gần nhất để đường vẽ mượt)
  const seriesLookup = {};
  for (const item of [portfolioEntry, ...benchmarkEntries]) {
    const m = new Map();
    (item.growthSeries || []).forEach(pt => m.set(pt.date, pt.value100m));
    seriesLookup[item.id] = m;
  }

  // Lấy tối đa ~90 điểm đại diện trên trục ngày để biểu đồ Recharts render cực mượt
  const step = sortedDates.length > 90 ? Math.ceil(sortedDates.length / 90) : 1;
  const sampledDates = sortedDates.filter((_, i) => i % step === 0 || i === sortedDates.length - 1);

  const lastKnown = {};
  const chartData = sampledDates.map(date => {
    const row = { date };
    for (const item of [portfolioEntry, ...benchmarkEntries]) {
      const exact = seriesLookup[item.id].get(date);
      if (exact !== undefined) {
        lastKnown[item.id] = exact;
      }
      if (lastKnown[item.id] !== undefined) {
        row[item.id] = lastKnown[item.id];
      }
    }
    return row;
  });

  // 6. Đưa ra kết luận Đấu trường (Verdict)
  const vn30Etf = benchmarkEntries.find(b => b.id === 'E1VFVN30');
  const diamondEtf = benchmarkEntries.find(b => b.id === 'FUEVFVND');
  const vnindexBm = benchmarkEntries.find(b => b.id === 'VNINDEX');
  const savingsBm = benchmarkEntries.find(b => b.id === 'SAVINGS');

  const etfList = benchmarkEntries.filter(b => b.source === 'dnse_stock');
  const beatenEtfs = etfList.filter(b => portfolioEntry.totalReturnPct > b.totalReturnPct).length;

  let verdict = {
    code: 'COMPETITIVE',
    badge: `Hạng #${portfolioRank} / ${leaderboard.length}`,
    color: 'blue',
    title: 'Hiệu suất bám sát các Quỹ ETF hàng đầu Việt Nam',
    summary: `Danh mục của bạn đang xếp hạng #${portfolioRank}/${leaderboard.length} trên đấu trường.`,
  };

  if (portfolioRank === 1 && leaderboard.length > 1) {
    verdict = {
      code: 'CHAMPION',
      badge: `🏆 Vô Địch #1 / ${leaderboard.length}`,
      color: 'emerald',
      title: 'Tự đầu tư đang VƯỢT MẶT toàn bộ Quỹ ETF & Thị trường!',
      summary: vn30Etf
        ? `Bạn tạo ra Alpha +${vn30Etf.alphaVsPortfolio}% so với ETF VN30 (E1VFVN30)${diamondEtf ? ` và +${diamondEtf.alphaVsPortfolio}% so với ETF Diamond (FUEVFVND)` : ''}.`
        : 'Chiến lược chọn cổ phiếu chủ động của bạn đang mang lại giá trị gia tăng rõ rệt.',
    };
  } else if (etfList.length > 0 && beatenEtfs >= Math.ceil(etfList.length / 2)) {
    verdict = {
      code: 'OUTPERFORM',
      badge: `💪 Hạng #${portfolioRank} / ${leaderboard.length}`,
      color: 'emerald',
      title: `Vượt mặt ${beatenEtfs}/${etfList.length} Quỹ ETF nội địa`,
      summary: vnindexBm
        ? `Tạo Alpha ${vnindexBm.alphaVsPortfolio >= 0 ? '+' : ''}${vnindexBm.alphaVsPortfolio}% so với VN-Index. Tiếp tục duy trì kỷ luật chọn cổ phiếu.`
        : 'Danh mục đang có lợi thế tốt so với mặt bằng quỹ thụ động.',
    };
  } else if (savingsBm && portfolioEntry.totalReturnPct < savingsBm.totalReturnPct) {
    verdict = {
      code: 'UNDERPERFORM_SAVINGS',
      badge: `🚨 Hạng #${portfolioRank} / ${leaderboard.length}`,
      color: 'rose',
      title: 'Đang thấp hơn cả kênh Tiết Kiệm Ngân Hàng 12T',
      summary: `Hiệu suất đang kém Tiết kiệm ${Math.abs(savingsBm.alphaVsPortfolio)}%. Nên rà soát lại các mã kéo lùi hiệu suất hoặc cân nhắc phân bổ một phần vào ETF lõi (E1VFVN30 / FUEVFVND).`,
    };
  } else if (etfList.length > 0) {
    verdict = {
      code: 'UNDERPERFORM_ETF',
      badge: `⚠️ Hạng #${portfolioRank} / ${leaderboard.length}`,
      color: 'amber',
      title: 'Đang đi sau các Quỹ ETF thụ động',
      summary: diamondEtf
        ? `Tạm kém ETF Diamond (${diamondEtf.totalReturnPct}%) và ETF VN30 (${vn30Etf?.totalReturnPct ?? '—'}%). Có thể áp dụng chiến lược Core-Satellite (50% ETF lõi + 50% cổ phiếu chọn lọc).`
        : 'Cần rà soát lại tỷ trọng và điểm mua bán để cải thiện Alpha.',
    };
  }

  return {
    portfolio: portfolioEntry,
    benchmarks: benchmarkEntries,
    leaderboard,
    chartData,
    verdict,
    periodRange: {
      startDate: sortedDates[0] || effectiveStart,
      endDate: sortedDates[sortedDates.length - 1] || effectiveEnd,
    },
  };
}
