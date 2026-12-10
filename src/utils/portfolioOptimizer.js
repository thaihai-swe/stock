/**
 * Động cơ Phân Tích Tương Quan Danh Mục (Pearson Correlation Matrix)
 * & Lập Kế Hoạch Tái Cân Bằng Danh Mục chuẩn lô 100 cp TTCK Việt Nam (Portfolio Rebalancer)
 */

/**
 * Trích xuất chuỗi lợi suất ngày và độ biến động năm hóa (Annualized Volatility %) từ nến DNSE OHLC
 */
export function extractDailyReturnsFromOhlc(ohlcData) {
  const raw = ohlcData?.data || ohlcData || {};
  const tArr = Array.isArray(raw.t) ? raw.t : [];
  const cArr = Array.isArray(raw.c) ? raw.c : [];

  const points = [];
  for (let i = 0; i < Math.min(tArr.length, cArr.length); i++) {
    const ts = Number(tArr[i]);
    const close = Number(cArr[i]);
    if (!ts || !close || close <= 0) continue;
    const date = new Date(ts * 1000).toISOString().slice(0, 10);
    points.push({ date, close, ts });
  }
  points.sort((a, b) => a.ts - b.ts);

  // Loại bỏ ngày trùng (giữ giá đóng cửa mới nhất trong ngày)
  const deduped = [];
  for (const pt of points) {
    if (deduped.length > 0 && deduped[deduped.length - 1].date === pt.date) {
      deduped[deduped.length - 1] = pt;
    } else {
      deduped.push(pt);
    }
  }

  const returnMap = new Map();
  const returns = [];
  for (let i = 1; i < deduped.length; i++) {
    const prev = deduped[i - 1].close;
    const curr = deduped[i].close;
    if (prev > 0 && curr > 0) {
      const r = (curr - prev) / prev;
      returnMap.set(deduped[i].date, r);
      returns.push(r);
    }
  }

  let annualizedVol = null;
  if (returns.length >= 5) {
    const mean = returns.reduce((s, v) => s + v, 0) / returns.length;
    const variance = returns.reduce((s, v) => s + (v - mean) ** 2, 0) / (returns.length - 1);
    annualizedVol = parseFloat((Math.sqrt(Math.max(0, variance)) * Math.sqrt(252) * 100).toFixed(1));
  }

  return {
    returnMap,
    returnsCount: returns.length,
    annualizedVol,
  };
}

/**
 * Tính hệ số tương quan Pearson r giữa 2 chuỗi lợi suất ngày trên các phiên giao dịch trùng ngày
 */
export function computePairwisePearson(mapA, mapB, minCommonDays = 10) {
  if (!mapA || !mapB || mapA.size === 0 || mapB.size === 0) {
    return { r: null, commonDays: 0 };
  }

  const xs = [];
  const ys = [];
  for (const [date, valA] of mapA.entries()) {
    if (mapB.has(date)) {
      xs.push(valA);
      ys.push(mapB.get(date));
    }
  }

  const n = xs.length;
  if (n < minCommonDays) {
    return { r: null, commonDays: n };
  }

  const meanX = xs.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;

  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  if (denom <= 1e-12) {
    return { r: 0, commonDays: n };
  }

  const r = Math.max(-1, Math.min(1, num / denom));
  return { r: parseFloat(r.toFixed(2)), commonDays: n };
}

/**
 * Tính Ma trận Tương quan (Correlation Matrix) cho danh sách mã cổ phiếu đang nắm giữ
 */
export function computeCorrelationMatrix(symbols = [], ohlcBySymbol = {}, fundamentalsMap = {}) {
  const cleanSymbols = Array.from(new Set(symbols.map(s => String(s || '').toUpperCase()).filter(Boolean)));
  const n = cleanSymbols.length;

  const seriesBySymbol = {};
  const volatilities = {};

  for (const sym of cleanSymbols) {
    const extracted = extractDailyReturnsFromOhlc(ohlcBySymbol[sym]);
    seriesBySymbol[sym] = extracted;
    if (extracted.annualizedVol != null) {
      volatilities[sym] = extracted.annualizedVol;
    } else {
      const beta = Number(fundamentalsMap[sym]?.technicals?.beta);
      volatilities[sym] = Number.isFinite(beta) && beta > 0 ? parseFloat((beta * 18).toFixed(1)) : 22.0;
    }
  }

  const matrix = [];
  const highRiskPairs = [];
  const diversifierPairs = [];
  let offDiagSum = 0;
  let offDiagCount = 0;
  let realPairsCount = 0;

  for (let i = 0; i < n; i++) {
    const symA = cleanSymbols[i];
    const row = [];
    for (let j = 0; j < n; j++) {
      const symB = cleanSymbols[j];
      if (i === j) {
        row.push({ r: 1, commonDays: seriesBySymbol[symA].returnsCount, isEstimated: false });
        continue;
      }

      const pair = computePairwisePearson(seriesBySymbol[symA].returnMap, seriesBySymbol[symB].returnMap, 10);
      let r = pair.r;
      let isEstimated = false;

      if (r === null) {
        // Fallback ước lượng theo cùng nhóm ngành khi không có đủ dữ liệu nến lịch sử
        const sectorA = fundamentalsMap[symA]?.sector || fundamentalsMap[symA]?.industry || '';
        const sectorB = fundamentalsMap[symB]?.sector || fundamentalsMap[symB]?.industry || '';
        r = sectorA && sectorB && sectorA === sectorB ? 0.72 : 0.35;
        isEstimated = true;
      } else {
        realPairsCount += 1;
      }

      row.push({ r, commonDays: pair.commonDays, isEstimated });

      if (j > i) {
        offDiagSum += r;
        offDiagCount += 1;
        if (r >= 0.7) {
          highRiskPairs.push({
            symA,
            symB,
            r,
            commonDays: pair.commonDays,
            isEstimated,
            severity: r >= 0.8 ? 'high' : 'moderate',
          });
        } else if (r <= 0.25) {
          diversifierPairs.push({
            symA,
            symB,
            r,
            commonDays: pair.commonDays,
            isEstimated,
          });
        }
      }
    }
    matrix.push(row);
  }

  highRiskPairs.sort((a, b) => b.r - a.r);
  diversifierPairs.sort((a, b) => a.r - b.r);

  const avgCorrelation = offDiagCount > 0 ? parseFloat((offDiagSum / offDiagCount).toFixed(2)) : 0;
  const diversificationScore = n <= 1
    ? 0
    : Math.round(Math.max(0, Math.min(100, (1 - Math.max(0, avgCorrelation)) * 100)));

  let verdict = 'Chưa đủ mã để đo tương quan';
  let verdictTone = 'neutral';
  if (n >= 2) {
    if (avgCorrelation >= 0.68) {
      verdict = 'Rủi ro đồng pha cao — Danh mục dễ giảm sâu cùng lúc';
      verdictTone = 'danger';
    } else if (avgCorrelation >= 0.45) {
      verdict = 'Tương quan trung bình — Có thể bổ sung thêm mã phòng thủ khác ngành';
      verdictTone = 'warning';
    } else {
      verdict = 'Đa dạng hóa tốt — Các mã hỗ trợ cân bằng biến động hiệu quả';
      verdictTone = 'good';
    }
  }

  return {
    symbols: cleanSymbols,
    matrix,
    volatilities,
    highRiskPairs,
    diversifierPairs,
    avgCorrelation,
    diversificationScore,
    verdict,
    verdictTone,
    hasRealCandleData: realPairsCount > 0,
  };
}

/**
 * Sinh bộ tỷ trọng mục tiêu theo chiến lược định sẵn (tổng chính xác 100.0%)
 */
export function buildTargetWeightPreset(portfolio = [], marketPrices = {}, preset = 'equal', volatilities = {}) {
  const valid = portfolio.filter(p => p && p.symbol && p.totalQty > 0);
  const n = valid.length;
  if (n === 0) return {};

  const rawWeights = {};

  if (preset === 'current') {
    let totalVal = 0;
    const vals = {};
    for (const p of valid) {
      const price = marketPrices[p.symbol]?.price || p.avgCost || 0;
      const val = p.totalQty * price;
      vals[p.symbol] = val;
      totalVal += val;
    }
    for (const p of valid) {
      rawWeights[p.symbol] = totalVal > 0 ? (vals[p.symbol] / totalVal) * 100 : (100 / n);
    }
  } else if (preset === 'risk_parity') {
    let invVolSum = 0;
    const invVols = {};
    for (const p of valid) {
      const vol = Math.max(5, Number(volatilities[p.symbol]) || 22);
      const inv = 1 / vol;
      invVols[p.symbol] = inv;
      invVolSum += inv;
    }
    for (const p of valid) {
      rawWeights[p.symbol] = invVolSum > 0 ? (invVols[p.symbol] / invVolSum) * 100 : (100 / n);
    }
  } else {
    // 'equal'
    for (const p of valid) {
      rawWeights[p.symbol] = 100 / n;
    }
  }

  // Làm tròn 1 chữ số thập phân và chỉnh mã cuối sao cho tổng đúng 100.0%
  const result = {};
  let running = 0;
  valid.forEach((p, idx) => {
    if (idx === n - 1) {
      result[p.symbol] = parseFloat(Math.max(0, 100 - running).toFixed(1));
    } else {
      const w = parseFloat((rawWeights[p.symbol] || 0).toFixed(1));
      result[p.symbol] = w;
      running += w;
    }
  });

  return result;
}

/**
 * Động cơ lập kế hoạch Tái cân bằng Danh mục chuẩn lô 100 cổ phiếu (HOSE/HNX/UPCoM)
 */
export function computeRebalancePlan({
  portfolio = [],
  marketPrices = {},
  targetWeights = {},
  extraCash = 0,
  lotSize = 100,
  feePct = 0.15,
  taxPct = 0.1,
} = {}) {
  const valid = portfolio.filter(p => p && p.symbol && p.totalQty > 0);
  const safeLotSize = Math.max(1, Number(lotSize) || 100);
  const safeExtraCash = Number.isFinite(Number(extraCash)) ? Number(extraCash) : 0;

  let currentTotalValue = 0;
  const enriched = valid.map(p => {
    const price = Number(marketPrices[p.symbol]?.price || p.avgCost || 0);
    const currentValue = Math.round(p.totalQty * price);
    currentTotalValue += currentValue;
    return {
      symbol: p.symbol,
      currentQty: p.totalQty,
      avgCost: p.avgCost || 0,
      price,
      currentValue,
    };
  });

  const weightSum = parseFloat(
    enriched.reduce((sum, item) => sum + Math.max(0, Number(targetWeights[item.symbol]) || 0), 0).toFixed(2)
  );
  const targetTotalValue = Math.max(0, currentTotalValue + safeExtraCash);

  let totalBuyValue = 0;
  let totalSellValue = 0;
  let totalEstimatedFees = 0;
  let totalEstimatedTaxes = 0;
  let postTotalValue = 0;

  const items = enriched.map(item => {
    const currentWeightPct = currentTotalValue > 0
      ? parseFloat(((item.currentValue / currentTotalValue) * 100).toFixed(1))
      : 0;
    const rawTargetWeight = Math.max(0, Number(targetWeights[item.symbol]) || 0);
    const effectiveTargetWeightPct = weightSum > 0
      ? (rawTargetWeight / weightSum) * 100
      : currentWeightPct;

    const targetValue = Math.round(targetTotalValue * (effectiveTargetWeightPct / 100));
    const rawDeltaValue = targetValue - item.currentValue;
    const rawDeltaShares = item.price > 0 ? rawDeltaValue / item.price : 0;

    let deltaShares = Math.round(rawDeltaShares / safeLotSize) * safeLotSize;
    // Không thể bán vượt quá số lượng đang nắm giữ
    if (deltaShares < -item.currentQty) {
      deltaShares = -Math.floor(item.currentQty / safeLotSize) * safeLotSize;
    }

    const action = deltaShares > 0 ? 'BUY' : (deltaShares < 0 ? 'SELL' : 'HOLD');
    const tradeQty = Math.abs(deltaShares);
    const tradeValue = Math.round(tradeQty * item.price);
    const estimatedFee = Math.round(tradeValue * (feePct / 100));
    const estimatedTax = action === 'SELL' ? Math.round(tradeValue * (taxPct / 100)) : 0;

    if (action === 'BUY') totalBuyValue += tradeValue;
    if (action === 'SELL') totalSellValue += tradeValue;
    totalEstimatedFees += estimatedFee;
    totalEstimatedTaxes += estimatedTax;

    const postQty = item.currentQty + deltaShares;
    const postValue = Math.round(postQty * item.price);
    postTotalValue += postValue;

    return {
      ...item,
      currentWeightPct,
      targetWeightPct: parseFloat(rawTargetWeight.toFixed(1)),
      driftPct: parseFloat((currentWeightPct - rawTargetWeight).toFixed(1)),
      targetValue,
      deltaShares,
      tradeQty,
      action,
      tradeValue,
      estimatedFee,
      estimatedTax,
      postQty,
      postValue,
      postWeightPct: 0, // sẽ điền sau khi có postTotalValue
    };
  });

  const finalItems = items.map(it => ({
    ...it,
    postWeightPct: postTotalValue > 0 ? parseFloat(((it.postValue / postTotalValue) * 100).toFixed(1)) : 0,
  }));

  const netCashNeeded = Math.round(totalBuyValue - totalSellValue + totalEstimatedFees + totalEstimatedTaxes);
  const leftoverCash = Math.round(safeExtraCash - netCashNeeded);

  return {
    items: finalItems,
    summary: {
      currentTotalValue: Math.round(currentTotalValue),
      targetTotalValue: Math.round(targetTotalValue),
      postTotalValue: Math.round(postTotalValue),
      extraCash: Math.round(safeExtraCash),
      weightSum,
      isWeightBalanced: Math.abs(weightSum - 100) <= 0.2,
      totalBuyValue: Math.round(totalBuyValue),
      totalSellValue: Math.round(totalSellValue),
      totalEstimatedFees: Math.round(totalEstimatedFees),
      totalEstimatedTaxes: Math.round(totalEstimatedTaxes),
      netCashNeeded,
      leftoverCash,
      buyCount: finalItems.filter(i => i.action === 'BUY').length,
      sellCount: finalItems.filter(i => i.action === 'SELL').length,
    },
  };
}

/**
 * Máy tính khối lượng vào lệnh (Position Sizing Calculator) chuẩn lô 100 cp TTCK Việt Nam.
 * Tính số cổ phiếu tối ưu làm tròn xuống lô 100 cp sao cho:
 * 1. Không vượt quá % rủi ro tối đa trên tổng vốn khi chạm giá cắt lỗ (Stop-Loss).
 * 2. Không vượt quá % tỷ trọng tối đa cho phép trên 1 mã cổ phiếu (Position Cap).
 * 3. Tính thêm tỷ lệ Reward / Risk (R:R) nếu người dùng nhập giá mục tiêu (Take-Profit).
 */
export function computePositionSizing({
  totalCapital = 0,
  riskPct = 2,
  entryPrice = 0,
  stopLossPrice = 0,
  targetPrice = 0,
  maxPositionWeightPct = 25,
  feePct = 0.15,
  lotSize = 100,
} = {}) {
  const capital = Math.max(0, Number(totalCapital) || 0);
  const riskPercent = Math.max(0, Math.min(100, Number(riskPct) || 0));
  const entry = Math.max(0, Number(entryPrice) || 0);
  const stopLoss = Math.max(0, Number(stopLossPrice) || 0);
  const target = Math.max(0, Number(targetPrice) || 0);
  const maxWeight = Math.max(1, Math.min(100, Number(maxPositionWeightPct) || 100));
  const fee = Math.max(0, Number(feePct) || 0);
  const lot = Math.max(1, Math.round(Number(lotSize) || 100));

  if (capital <= 0 || entry <= 0 || stopLoss <= 0 || stopLoss >= entry) {
    return {
      isValid: false,
      error: stopLoss >= entry && entry > 0 && stopLoss > 0
        ? 'Giá cắt lỗ (Stop-Loss) phải thấp hơn Giá vào lệnh.'
        : 'Vui lòng nhập đầy đủ Tổng vốn, Giá vào lệnh và Giá cắt lỗ hợp lệ.',
      recommendedShares: 0,
      orderValue: 0,
      totalCostWithFee: 0,
      riskBudgetVnd: Math.round(capital * (riskPercent / 100)),
      actualRiskVnd: 0,
      actualRiskPct: 0,
      portfolioWeightPct: 0,
      stopLossPct: 0,
      limitedBy: 'none',
      rrRatio: null,
      expectedProfitVnd: 0,
      rrVerdict: null,
    };
  }

  const riskBudgetVnd = capital * (riskPercent / 100);
  const entryCostPerShare = entry * (1 + fee / 100);
  const riskPerShare = entryCostPerShare - stopLoss;
  const stopLossPct = parseFloat((((entry - stopLoss) / entry) * 100).toFixed(2));

  // Số cổ phiếu theo hạn mức rủi ro (làm tròn xuống lô 100 cp để không bao giờ vượt ngân sách rủi ro)
  const sharesByRisk = riskPerShare > 0
    ? Math.floor((riskBudgetVnd / riskPerShare) / lot) * lot
    : 0;

  // Số cổ phiếu theo trần tỷ trọng tối đa 1 mã (tránh all-in khi đặt Stop-Loss quá sát)
  const maxAllocationVnd = capital * (maxWeight / 100);
  const sharesByWeight = entryCostPerShare > 0
    ? Math.floor((maxAllocationVnd / entryCostPerShare) / lot) * lot
    : 0;

  const recommendedShares = Math.max(0, Math.min(sharesByRisk, sharesByWeight));
  const limitedBy = sharesByWeight < sharesByRisk ? 'weight_cap' : 'risk_budget';

  const orderValue = Math.round(recommendedShares * entry);
  const totalCostWithFee = Math.round(recommendedShares * entryCostPerShare);
  const portfolioWeightPct = capital > 0 ? parseFloat(((totalCostWithFee / capital) * 100).toFixed(1)) : 0;
  const actualRiskVnd = Math.round(recommendedShares * riskPerShare);
  const actualRiskPct = capital > 0 ? parseFloat(((actualRiskVnd / capital) * 100).toFixed(2)) : 0;

  let rrRatio = null;
  let expectedProfitVnd = 0;
  let targetGainPct = 0;
  let rrVerdict = null;

  if (target > entry) {
    const rewardPerShare = target - entryCostPerShare;
    expectedProfitVnd = Math.round(recommendedShares * Math.max(0, rewardPerShare));
    targetGainPct = parseFloat((((target - entry) / entry) * 100).toFixed(2));
    if (riskPerShare > 0 && rewardPerShare > 0) {
      rrRatio = parseFloat((rewardPerShare / riskPerShare).toFixed(2));
      if (rrRatio >= 2.5) rrVerdict = { label: 'Xuất sắc (≥ 2.5:1)', tone: 'good' };
      else if (rrRatio >= 2.0) rrVerdict = { label: 'Đạt chuẩn kỷ luật (≥ 2:1)', tone: 'good' };
      else if (rrRatio >= 1.5) rrVerdict = { label: 'Chấp nhận được', tone: 'warning' };
      else rrVerdict = { label: 'Kém (< 1.5:1 — Cân nhắc bỏ qua)', tone: 'danger' };
    }
  }

  return {
    isValid: true,
    error: '',
    recommendedShares,
    sharesByRisk,
    sharesByWeight,
    limitedBy,
    orderValue,
    totalCostWithFee,
    portfolioWeightPct,
    riskBudgetVnd: Math.round(riskBudgetVnd),
    actualRiskVnd,
    actualRiskPct,
    stopLossPct,
    rrRatio,
    expectedProfitVnd,
    targetGainPct,
    rrVerdict,
  };
}
