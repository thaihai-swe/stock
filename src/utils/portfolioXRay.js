/**
 * Động cơ X-Ray Cơ Bản Toàn Danh Mục (Portfolio Fundamental X-Ray)
 * & Đo Sức Mạnh Tương Đối so với VN-Index (Relative Strength — RS Ranking)
 */

/**
 * 1. PORTFOLIO FUNDAMENTAL X-RAY
 * Tính các chỉ số cơ bản gia quyền theo giá trị thị trường của cả danh mục:
 * - P/E & P/B dùng Trung bình Điều hòa gia quyền (Weighted Harmonic Mean — chuẩn quỹ đầu tư)
 * - ROE, MoS %, Cổ tức %, Điểm 3 tầng dùng Trung bình Cộng gia quyền (Weighted Arithmetic Mean)
 * - Đối chiếu trực tiếp với VN-Index (P/E, P/B, ROE proxy)
 */
export function computePortfolioFundamentalXRay({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  vnindexBenchmark = null, // { pe, pb, roe }
} = {}) {
  const activeHoldings = (portfolio || []).filter(p => p && p.symbol && p.totalQty > 0);
  const benchPE = Number(vnindexBenchmark?.pe ?? vnindexBenchmark?.currentPE) || 12.5;
  const benchPB = Number(vnindexBenchmark?.pb ?? vnindexBenchmark?.currentPB) || 1.75;
  const benchROE = Number(vnindexBenchmark?.roe ?? vnindexBenchmark?.derivedMetrics?.roeProxy) || 14.0;

  let totalValue = 0;
  const enriched = activeHoldings.map(p => {
    const sym = p.symbol.toUpperCase();
    const f = fundamentalsMap[sym] || {};
    const price = Number(marketPrices[sym]?.price || f.close || p.avgCost || 0);
    const value = Math.round(p.totalQty * price);
    totalValue += value;

    const pe = Number(f.valuation?.pe);
    const pb = Number(f.valuation?.pb);
    const mos = Number(f.valuation?.marginOfSafety);
    const upside = Number(f.valuation?.upside);
    const fairValue = Number(f.valuation?.fairValue || f.valuation?.consensusFairValue);
    const roe = Number(f.profitability?.roe);
    const netMargin = Number(f.profitability?.netMargin);
    const divYield = Number(f.dividends?.yield);
    const compositeScore = Number(f.valuation?.threeLayerDecision?.compositeScore);
    const debtToEquity = Number(f.health?.debtToEquity);

    const hasValidPE = Number.isFinite(pe) && pe > 0 && pe < 200;
    const hasValidPB = Number.isFinite(pb) && pb > 0 && pb < 50;
    const hasValidMoS = Number.isFinite(mos);
    const hasValidROE = Number.isFinite(roe);

    let valuationZone = 'unknown';
    if (hasValidMoS) {
      if (mos >= 15) valuationZone = 'cheap';
      else if (mos >= -10) valuationZone = 'fair';
      else valuationZone = 'expensive';
    }

    return {
      symbol: sym,
      sector: f.sector || f.industry || 'Khác',
      qty: p.totalQty,
      price,
      value,
      weightPct: 0,
      pe: hasValidPE ? parseFloat(pe.toFixed(2)) : null,
      pb: hasValidPB ? parseFloat(pb.toFixed(2)) : null,
      roe: hasValidROE ? parseFloat(roe.toFixed(1)) : null,
      netMargin: Number.isFinite(netMargin) ? parseFloat(netMargin.toFixed(1)) : null,
      divYield: Number.isFinite(divYield) && divYield >= 0 ? parseFloat(divYield.toFixed(2)) : 0,
      marginOfSafety: hasValidMoS ? parseFloat(mos.toFixed(1)) : null,
      upside: Number.isFinite(upside) ? parseFloat(upside.toFixed(1)) : null,
      fairValue: Number.isFinite(fairValue) && fairValue > 0 ? Math.round(fairValue) : null,
      compositeScore: Number.isFinite(compositeScore) ? parseFloat(compositeScore.toFixed(1)) : null,
      debtToEquity: Number.isFinite(debtToEquity) ? parseFloat(debtToEquity.toFixed(2)) : null,
      valuationRating: f.valuation?.valuationRating || '',
      valuationZone,
      hasData: Boolean(f && (hasValidPE || hasValidPB || hasValidROE || hasValidMoS)),
    };
  });

  // Tích lũy gia quyền
  let peInvSum = 0;
  let peWeightSum = 0;
  let pbInvSum = 0;
  let pbWeightSum = 0;
  let roeSum = 0;
  let roeWeightSum = 0;
  let mosSum = 0;
  let mosWeightSum = 0;
  let divSum = 0;
  let divWeightSum = 0;
  let scoreSum = 0;
  let scoreWeightSum = 0;

  let cheapWeight = 0;
  let fairWeight = 0;
  let expensiveWeight = 0;
  let coveredWeight = 0;

  const items = enriched
    .map(item => {
      const weight = totalValue > 0 ? item.value / totalValue : 0;
      const weightPct = parseFloat((weight * 100).toFixed(1));

      if (item.hasData) coveredWeight += weight;
      if (item.pe !== null && item.pe > 0) {
        peInvSum += weight / item.pe;
        peWeightSum += weight;
      }
      if (item.pb !== null && item.pb > 0) {
        pbInvSum += weight / item.pb;
        pbWeightSum += weight;
      }
      if (item.roe !== null) {
        roeSum += weight * item.roe;
        roeWeightSum += weight;
      }
      if (item.marginOfSafety !== null) {
        mosSum += weight * item.marginOfSafety;
        mosWeightSum += weight;
      }
      if (item.divYield !== null) {
        divSum += weight * item.divYield;
        divWeightSum += weight;
      }
      if (item.compositeScore !== null) {
        scoreSum += weight * item.compositeScore;
        scoreWeightSum += weight;
      }

      if (item.valuationZone === 'cheap') cheapWeight += weightPct;
      else if (item.valuationZone === 'fair') fairWeight += weightPct;
      else if (item.valuationZone === 'expensive') expensiveWeight += weightPct;

      return { ...item, weightPct };
    })
    .sort((a, b) => b.value - a.value);

  // Trung bình điều hòa gia quyền cho P/E & P/B
  const portfolioPE = peInvSum > 0 && peWeightSum > 0
    ? parseFloat((peWeightSum / peInvSum).toFixed(2))
    : null;
  const portfolioPB = pbInvSum > 0 && pbWeightSum > 0
    ? parseFloat((pbWeightSum / pbInvSum).toFixed(2))
    : null;
  const portfolioROE = roeWeightSum > 0
    ? parseFloat((roeSum / roeWeightSum).toFixed(1))
    : null;
  const portfolioMoS = mosWeightSum > 0
    ? parseFloat((mosSum / mosWeightSum).toFixed(1))
    : null;
  const portfolioDivYield = divWeightSum > 0
    ? parseFloat((divSum / divWeightSum).toFixed(2))
    : null;
  const portfolioScore = scoreWeightSum > 0
    ? parseFloat((scoreSum / scoreWeightSum).toFixed(1))
    : null;

  const peVsVnindexPct = portfolioPE !== null && benchPE > 0
    ? parseFloat((((portfolioPE - benchPE) / benchPE) * 100).toFixed(1))
    : null;
  const pbVsVnindexPct = portfolioPB !== null && benchPB > 0
    ? parseFloat((((portfolioPB - benchPB) / benchPB) * 100).toFixed(1))
    : null;
  const roeVsVnindexPts = portfolioROE !== null
    ? parseFloat((portfolioROE - benchROE).toFixed(1))
    : null;

  // Nhận định tổng thể X-Ray
  let verdict = 'Chưa đủ dữ liệu cơ bản cho danh mục hiện tại.';
  let verdictTone = 'neutral';
  if (portfolioPE !== null && portfolioROE !== null) {
    const isCheaper = peVsVnindexPct !== null && peVsVnindexPct <= -5;
    const isHigherQuality = roeVsVnindexPts !== null && roeVsVnindexPts >= 1;
    if (isCheaper && isHigherQuality) {
      verdict = `Danh mục ĐẸP CHUẨN GIÁ TRỊ: Rẻ hơn VN-Index ${Math.abs(peVsVnindexPct)}% (P/E ${portfolioPE}x vs ${benchPE}x) với ROE vượt trội +${roeVsVnindexPts}%.`;
      verdictTone = 'good';
    } else if (isCheaper) {
      verdict = `Danh mục đang định giá chiết khấu hơn VN-Index ${Math.abs(peVsVnindexPct)}% (P/E ${portfolioPE}x vs ${benchPE}x).`;
      verdictTone = 'good';
    } else if (isHigherQuality) {
      verdict = `Danh mục thiên về chất lượng cao (ROE ${portfolioROE}% vs VN-Index ${benchROE}%), chấp nhận mức định giá cao hơn thị trường.`;
      verdictTone = 'info';
    } else if (peVsVnindexPct !== null && peVsVnindexPct > 15) {
      verdict = `Danh mục đang định giá cao hơn VN-Index +${peVsVnindexPct}% — cần kiểm soát biên an toàn và kỳ vọng tăng trưởng.`;
      verdictTone = 'warning';
    } else {
      verdict = `Mặt bằng định giá và hiệu quả sinh lời của danh mục tương đương VN-Index.`;
      verdictTone = 'info';
    }
  }

  return {
    items,
    summary: {
      totalValue: Math.round(totalValue),
      coveragePct: Math.round(coveredWeight * 100),
      portfolioPE,
      portfolioPB,
      portfolioROE,
      portfolioMoS,
      portfolioDivYield,
      portfolioScore,
      benchmark: {
        pe: parseFloat(benchPE.toFixed(2)),
        pb: parseFloat(benchPB.toFixed(2)),
        roe: parseFloat(benchROE.toFixed(1)),
      },
      peVsVnindexPct,
      pbVsVnindexPct,
      roeVsVnindexPts,
      zoneBreakdown: {
        cheapPct: parseFloat(cheapWeight.toFixed(1)),
        fairPct: parseFloat(fairWeight.toFixed(1)),
        expensivePct: parseFloat(expensiveWeight.toFixed(1)),
      },
      verdict,
      verdictTone,
    },
  };
}

/**
 * 2. TÍNH HIỆU SUẤT VN-INDEX TRÊN 4 KHUNG THỜI GIAN (1M, 3M, 6M, 1Y) TỪ NẾN NGÀY DNSE
 */
export function computeVnindexHorizonReturns(vnindexOhlc) {
  const raw = vnindexOhlc?.data || vnindexOhlc || {};
  const tArr = Array.isArray(raw.t) ? raw.t : [];
  const cArr = Array.isArray(raw.c) ? raw.c : [];

  const points = [];
  for (let i = 0; i < Math.min(tArr.length, cArr.length); i++) {
    const ts = Number(tArr[i]);
    const close = Number(cArr[i]);
    if (!ts || !close || close <= 0) continue;
    points.push({ ts, close });
  }
  points.sort((a, b) => a.ts - b.ts);

  if (points.length < 2) {
    return { m1: 0, m3: 0, m6: 0, y1: 0, hasRealData: false, latestClose: null };
  }

  const latest = points[points.length - 1];
  const calcReturnDaysAgo = (days) => {
    const targetTs = latest.ts - days * 86400;
    let ref = points[0];
    for (let i = points.length - 1; i >= 0; i--) {
      if (points[i].ts <= targetTs) {
        ref = points[i];
        break;
      }
    }
    if (!ref || ref.close <= 0) return 0;
    return parseFloat((((latest.close - ref.close) / ref.close) * 100).toFixed(2));
  };

  return {
    m1: calcReturnDaysAgo(30),
    m3: calcReturnDaysAgo(90),
    m6: calcReturnDaysAgo(180),
    y1: calcReturnDaysAgo(365),
    hasRealData: true,
    latestClose: Math.round(latest.close * 100) / 100,
  };
}

/**
 * 3. ĐO SỨC MẠNH TƯƠNG ĐỐI VS VN-INDEX (RELATIVE STRENGTH — RS RANKING)
 * So sánh hiệu suất 1M / 3M / 6M / 1Y của từng mã đang giữ (và Watchlist) với VN-Index.
 * Điểm RS tổng hợp (0..100): 50 = đồng pha VN-Index, >65 = Dẫn dắt (Leader), <40 = Suy yếu (Laggard).
 */
export function computeRelativeStrengthRanking({
  portfolio = [],
  watchlist = [],
  marketPrices = {},
  fundamentalsMap = {},
  vnindexReturns = { m1: 0, m3: 0, m6: 0, y1: 0 },
  includeWatchlist = false,
} = {}) {
  const heldSet = new Set(
    (portfolio || []).filter(p => p && p.symbol && p.totalQty > 0).map(p => p.symbol.toUpperCase())
  );
  const symbolList = Array.from(heldSet);

  if (includeWatchlist) {
    for (const w of (watchlist || [])) {
      const sym = w?.symbol?.toUpperCase();
      if (sym && !heldSet.has(sym)) {
        symbolList.push(sym);
      }
    }
  }

  const horizons = [
    { key: 'm1', weight: 0.25 },
    { key: 'm3', weight: 0.40 },
    { key: 'm6', weight: 0.20 },
    { key: 'y1', weight: 0.15 },
  ];

  const items = symbolList
    .map(sym => {
      const f = fundamentalsMap[sym] || {};
      const perf = f.performance || {};
      const isHolding = heldSet.has(sym);
      const holding = (portfolio || []).find(p => p.symbol?.toUpperCase() === sym);
      const price = Number(marketPrices[sym]?.price || f.close || holding?.avgCost || 0);

      const ret = {
        m1: Number.isFinite(Number(perf.m1)) ? parseFloat(Number(perf.m1).toFixed(2)) : null,
        m3: Number.isFinite(Number(perf.m3)) ? parseFloat(Number(perf.m3).toFixed(2)) : null,
        m6: Number.isFinite(Number(perf.m6)) ? parseFloat(Number(perf.m6).toFixed(2)) : null,
        y1: Number.isFinite(Number(perf.y1)) ? parseFloat(Number(perf.y1).toFixed(2)) : null,
      };

      const alpha = {};
      let weightedAlpha = 0;
      let validWeightSum = 0;

      for (const h of horizons) {
        if (ret[h.key] !== null) {
          const a = parseFloat((ret[h.key] - (Number(vnindexReturns[h.key]) || 0)).toFixed(2));
          alpha[h.key] = a;
          weightedAlpha += a * h.weight;
          validWeightSum += h.weight;
        } else {
          alpha[h.key] = null;
        }
      }

      const compositeAlpha = validWeightSum > 0
        ? parseFloat((weightedAlpha / validWeightSum).toFixed(2))
        : null;

      // Quy đổi compositeAlpha (%) sang thang điểm RS 0..100 (0% => 50 điểm, +25% => ~85 điểm, -25% => ~15 điểm)
      const rsScore = compositeAlpha !== null
        ? Math.round(Math.max(1, Math.min(99, 50 + compositeAlpha * 1.4)))
        : null;

      let tier = 'unknown';
      let tierLabel = 'Chưa đủ dữ liệu';
      if (rsScore !== null) {
        if (rsScore >= 70) {
          tier = 'leader';
          tierLabel = '🚀 Dẫn dắt mạnh';
        } else if (rsScore >= 55) {
          tier = 'outperform';
          tierLabel = '📈 Vượt trội VN-Index';
        } else if (rsScore >= 42) {
          tier = 'neutral';
          tierLabel = '⚖️ Đồng pha thị trường';
        } else {
          tier = 'laggard';
          tierLabel = '📉 Yếu hơn VN-Index';
        }
      }

      return {
        symbol: sym,
        sector: f.sector || f.industry || 'Khác',
        isHolding,
        price,
        range52wPercent: Number.isFinite(Number(perf.range52wPercent)) ? Math.round(Number(perf.range52wPercent)) : null,
        returns: ret,
        alpha,
        compositeAlpha,
        rsScore,
        tier,
        tierLabel,
      };
    })
    .sort((a, b) => (b.rsScore ?? -1) - (a.rsScore ?? -1));

  const validItems = items.filter(i => i.rsScore !== null);
  const leaders = validItems.filter(i => i.tier === 'leader' || i.tier === 'outperform');
  const laggards = validItems.filter(i => i.tier === 'laggard');
  const avgRsScore = validItems.length > 0
    ? Math.round(validItems.reduce((s, i) => s + i.rsScore, 0) / validItems.length)
    : null;

  return {
    items,
    vnindexReturns,
    summary: {
      totalCount: items.length,
      leadersCount: leaders.length,
      laggardsCount: laggards.length,
      avgRsScore,
      topLeader: leaders[0] || validItems[0] || null,
      weakestStock: laggards.length > 0 ? laggards[laggards.length - 1] : null,
    },
  };
}
