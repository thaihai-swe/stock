import {
  DISCIPLINE_TAGS,
  RISK_ALERT_WIN_RATE_THRESHOLD,
  STRATEGY_NARRATIVES,
} from './constants.js';

/**
 * Engine Phân Tích Hiệu Suất Chiến Lược & Tags (Trading Journal Analytics)
 */

export function analyzeStrategies(buyOrders = [], sellOrders = [], marketPrices = {}) {
  const buyMap = new Map();
  buyOrders.forEach(b => buyMap.set(b.id, b));

  // Hàm xác định 1 tag duy nhất cho lệnh mua
  function getBuyOrderTag(buyOrder) {
    if (buyOrder.tags && buyOrder.tags.length > 0 && buyOrder.tags[0]) {
      return buyOrder.tags[0];
    }
    return 'Chưa gắn thẻ';
  }

  const rawTags = Array.isArray(DISCIPLINE_TAGS)
    ? DISCIPLINE_TAGS
    : (DISCIPLINE_TAGS && typeof DISCIPLINE_TAGS === 'object'
        ? Object.values(DISCIPLINE_TAGS)
        : []);
  const disciplineTagNames = new Set(rawTags.map(t => t?.label || t?.id));

  // Hàm xác định 1 tag chiến lược duy nhất cho lệnh bán
  function getSellOrderTag(sellOrder) {
    if (sellOrder.tags && sellOrder.tags.length > 0) {
      const strat = sellOrder.tags.find(t => !disciplineTagNames.has(t));
      if (strat) return strat;
    }
    if (sellOrder.matchedLots && sellOrder.matchedLots.length > 0) {
      for (const m of sellOrder.matchedLots) {
        const parent = buyMap.get(m.buyOrderId);
        if (parent?.tags && parent.tags.length > 0) {
          const strat = parent.tags.find(t => !disciplineTagNames.has(t));
          if (strat) return strat;
        }
      }
    }
    if (sellOrder.tags && sellOrder.tags.length > 0 && sellOrder.tags[0]) {
      return sellOrder.tags[0];
    }
    return 'Chưa gắn thẻ';
  }

  // Thu thập tất cả các tags duy nhất trong hệ thống
  const allTagsSet = new Set();
  buyOrders.forEach(b => {
    allTagsSet.add(getBuyOrderTag(b));
  });

  sellOrders.forEach(s => {
    allTagsSet.add(getSellOrderTag(s));
  });

  const allTags = Array.from(allTagsSet);

  // Thống kê cho từng Tag
  const strategyList = allTags.map(tag => {
    // 1. Các lệnh bán chốt lời/lỗ liên quan đến tag này
    const closedTrades = sellOrders.filter(s => getSellOrderTag(s) === tag);
    const totalClosed = closedTrades.length;
    const winTrades = closedTrades.filter(s => (s.profitLoss || 0) > 0);
    const lossTrades = closedTrades.filter(s => (s.profitLoss || 0) < 0);
    const evenTrades = closedTrades.filter(s => (s.profitLoss || 0) === 0);

    const winCount = winTrades.length;
    const lossCount = lossTrades.length;
    const evenCount = evenTrades.length;
    const winRate = totalClosed > 0 ? parseFloat(((winCount / totalClosed) * 100).toFixed(1)) : 0;

    const totalRealizedPL = closedTrades.reduce((sum, s) => sum + (s.profitLoss || 0), 0);
    const avgPLPerTrade = totalClosed > 0 ? Math.round(totalRealizedPL / totalClosed) : 0;

    const totalWinAmount = winTrades.reduce((sum, s) => sum + s.profitLoss, 0);
    const totalLossAmount = Math.abs(lossTrades.reduce((sum, s) => sum + s.profitLoss, 0));

    const avgWin = winCount > 0 ? Math.round(totalWinAmount / winCount) : 0;
    const avgLoss = lossCount > 0 ? Math.round(totalLossAmount / lossCount) : 0;
    const winLossRatio = avgLoss > 0 ? parseFloat((avgWin / avgLoss).toFixed(2)) : (avgWin > 0 ? 99.9 : 0);
    const profitFactor = totalLossAmount > 0
      ? parseFloat((totalWinAmount / totalLossAmount).toFixed(2))
      : (totalWinAmount > 0 ? null : 0);
    const expectancyVnd = totalClosed > 0
      ? Math.round(((winCount / totalClosed) * avgWin) - ((lossCount / totalClosed) * avgLoss))
      : 0;

    const bestTrade = closedTrades.reduce((best, s) => {
      if (!best || (s.profitLoss || 0) > (best.profitLoss || 0)) return s;
      return best;
    }, null);

    const worstTrade = closedTrades.reduce((worst, s) => {
      if (!worst || (s.profitLoss || 0) < (worst.profitLoss || 0)) return s;
      return worst;
    }, null);

    // 2. Các vị thế đang nắm giữ (Active / Open Positions) thuộc tag này
    const activeLots = buyOrders.filter(b => {
      if (b.remainingQty <= 0) return false;
      return getBuyOrderTag(b) === tag;
    });

    const activeQty = activeLots.reduce((sum, b) => sum + b.remainingQty, 0);
    const activeCapital = activeLots.reduce((sum, b) => {
      const cost = b.costPerShare || b.price;
      return sum + (b.remainingQty * cost);
    }, 0);

    const activeMarketVal = activeLots.reduce((sum, b) => {
      const curPrice = marketPrices[b.symbol]?.price || (b.costPerShare || b.price);
      return sum + (b.remainingQty * curPrice);
    }, 0);

    const activeUnrealizedPL = Math.round(activeMarketVal - activeCapital);
    const activeUnrealizedPLPct = activeCapital > 0 ? parseFloat(((activeUnrealizedPL / activeCapital) * 100).toFixed(2)) : 0;
    const activeSymbols = Array.from(new Set(activeLots.map(b => b.symbol)));

    return {
      tag,
      totalClosed,
      winCount,
      lossCount,
      evenCount,
      winRate,
      totalRealizedPL,
      avgPLPerTrade,
      avgWin,
      avgLoss,
      winLossRatio,
      profitFactor,
      expectancyVnd,
      bestTrade,
      worstTrade,
      closedTrades,
      activeLots,
      activeQty,
      activeCapital: Math.round(activeCapital),
      activeMarketVal: Math.round(activeMarketVal),
      activeUnrealizedPL,
      activeUnrealizedPLPct,
      activeSymbols,
      totalActivity: totalClosed + activeLots.length,
    };
  }).filter(s => s.totalActivity > 0);

  // Sắp xếp mặc định: Tổng lãi/lỗ đã chốt giảm dần
  strategyList.sort((a, b) => b.totalRealizedPL - a.totalRealizedPL);

  // Thống kê toàn diện (Overall KPIs)
  const totalAllClosed = sellOrders.length;
  const totalAllWins = sellOrders.filter(s => (s.profitLoss || 0) > 0).length;
  const overallWinRate = totalAllClosed > 0 ? parseFloat(((totalAllWins / totalAllClosed) * 100).toFixed(1)) : 0;
  const overallRealizedPL = sellOrders.reduce((sum, s) => sum + (s.profitLoss || 0), 0);
  const totalHoldingCapital = strategyList.reduce((sum, s) => sum + s.activeCapital, 0);

  // Top performers
  const validClosedStrategies = strategyList.filter(s => s.totalClosed > 0);
  const topProfitStrategy = validClosedStrategies.length > 0 && validClosedStrategies[0].totalRealizedPL > 0
    ? validClosedStrategies[0]
    : null;

  const topWinRateStrategy = [...validClosedStrategies]
    .filter(s => s.totalClosed >= 1)
    .sort((a, b) => b.winRate - a.winRate)[0] || null;

  const topHoldingStrategy = [...strategyList]
    .filter(s => s.activeCapital > 0)
    .sort((a, b) => b.activeCapital - a.activeCapital)[0] || null;

  const riskAlertStrategy = [...validClosedStrategies]
    .filter(s => s.totalRealizedPL < 0 || s.winRate < RISK_ALERT_WIN_RATE_THRESHOLD)
    .sort((a, b) => a.totalRealizedPL - b.totalRealizedPL)[0] || null;

  // Tự động sinh Khuyến Nghị & Kỷ Luật Giao Dịch (Actionable Insights)
  const insights = [];

  if (topProfitStrategy) {
    const titleTemplate = STRATEGY_NARRATIVES.topProfitTitle || 'Chiến lược hiệu quả nhất: {tag}';
    const descTemplate = STRATEGY_NARRATIVES.topProfitDesc || 'Đã mang về tổng cộng +{profit}đ với tỷ lệ thắng {winRate}% ({winCount}/{totalClosed} lệnh). Tiếp tục phát huy thế mạnh này.';
    insights.push({
      type: 'success',
      icon: '🏆',
      title: titleTemplate.replace('{tag}', topProfitStrategy.tag),
      desc: descTemplate
        .replace('{profit}', new Intl.NumberFormat('vi-VN').format(topProfitStrategy.totalRealizedPL))
        .replace('{winRate}', String(topProfitStrategy.winRate))
        .replace('{winCount}', String(topProfitStrategy.winCount))
        .replace('{totalClosed}', String(topProfitStrategy.totalClosed)),
    });
  }

  if (riskAlertStrategy) {
    const titleTemplate = STRATEGY_NARRATIVES.riskAlertTitle || 'Cảnh báo chiến lược rủi ro: {tag}';
    const descTemplate = STRATEGY_NARRATIVES.riskAlertDesc || 'Chiến lược này đang ghi nhận {lossReason}. Hãy kiểm tra lại tiêu chí chọn điểm mua và kỷ luật cắt lỗ sớm.';
    const lossReason = riskAlertStrategy.totalRealizedPL < 0
      ? 'thua lỗ ' + new Intl.NumberFormat('vi-VN').format(riskAlertStrategy.totalRealizedPL) + 'đ'
      : 'tỷ lệ thắng chỉ ' + riskAlertStrategy.winRate + '%';
    insights.push({
      type: 'warning',
      icon: '⚠️',
      title: titleTemplate.replace('{tag}', riskAlertStrategy.tag),
      desc: descTemplate
        .replace('{lossReason}', lossReason),
    });
  }

  if (topHoldingStrategy && totalHoldingCapital > 0) {
    const allocPct = ((topHoldingStrategy.activeCapital / totalHoldingCapital) * 100).toFixed(1);
    const titleTemplate = STRATEGY_NARRATIVES.topHoldingTitle || 'Tập trung nguồn vốn: {tag}';
    const descTemplate = STRATEGY_NARRATIVES.topHoldingDesc || 'Chiếm {allocPct}% tổng vốn đang nắm giữ ({capital}đ) qua {symbolCount} mã ({symbols}).';
    insights.push({
      type: 'info',
      icon: '💼',
      title: titleTemplate.replace('{tag}', topHoldingStrategy.tag),
      desc: descTemplate
        .replace('{allocPct}', allocPct)
        .replace('{capital}', new Intl.NumberFormat('vi-VN').format(topHoldingStrategy.activeCapital))
        .replace('{symbolCount}', String(topHoldingStrategy.activeSymbols.length))
        .replace('{symbols}', topHoldingStrategy.activeSymbols.join(', ')),
    });
  }

  return {
    strategyList,
    totalAllClosed,
    overallWinRate,
    overallRealizedPL,
    totalHoldingCapital,
    topProfitStrategy,
    topWinRateStrategy,
    topHoldingStrategy,
    riskAlertStrategy,
    insights,
  };
}

function resolveTradeReturnPct(trade) {
  if (trade == null) return 0;
  if (trade.profitLossPct != null && Number.isFinite(Number(trade.profitLossPct))) {
    return Number(trade.profitLossPct);
  }
  const cost = Number(trade.totalCost || 0);
  const pl = Number(trade.profitLoss || 0);
  return cost > 0 ? (pl / cost) * 100 : 0;
}

/**
 * Tính trọn bộ chỉ số chất lượng giao dịch cho 1 nhóm lệnh đã chốt:
 * Win Rate, Avg Win/Loss (VNĐ & %), Payoff Ratio, Profit Factor, Expectancy (VNĐ & %), Chuỗi thắng/thua.
 */
export function computeTradeBucketStats(trades = []) {
  const list = Array.isArray(trades) ? trades : [];
  const totalTrades = list.length;

  if (totalTrades === 0) {
    return {
      totalTrades: 0,
      winCount: 0,
      lossCount: 0,
      evenCount: 0,
      winRate: 0,
      lossRate: 0,
      grossProfit: 0,
      grossLoss: 0,
      netProfit: 0,
      avgWin: 0,
      avgLoss: 0,
      avgWinPct: 0,
      avgLossPct: 0,
      payoffRatio: 0,
      profitFactor: 0,
      expectancyVnd: 0,
      expectancyPct: 0,
      maxWinStreak: 0,
      maxLossStreak: 0,
      bestTrade: null,
      worstTrade: null,
      edgeTier: 'neutral',
      edgeLabel: 'Chưa có dữ liệu',
    };
  }

  const winTrades = [];
  const lossTrades = [];
  const evenTrades = [];
  let grossProfit = 0;
  let grossLoss = 0;
  let netProfit = 0;
  let winPctSum = 0;
  let lossPctSum = 0;
  let bestTrade = null;
  let worstTrade = null;

  for (const t of list) {
    const pl = Number(t.profitLoss || 0);
    const pct = resolveTradeReturnPct(t);
    netProfit += pl;

    if (pl > 0) {
      winTrades.push(t);
      grossProfit += pl;
      winPctSum += pct;
    } else if (pl < 0) {
      lossTrades.push(t);
      grossLoss += Math.abs(pl);
      lossPctSum += Math.abs(pct);
    } else {
      evenTrades.push(t);
    }

    if (!bestTrade || pl > Number(bestTrade.profitLoss || 0)) bestTrade = t;
    if (!worstTrade || pl < Number(worstTrade.profitLoss || 0)) worstTrade = t;
  }

  const winCount = winTrades.length;
  const lossCount = lossTrades.length;
  const evenCount = evenTrades.length;
  const winProb = winCount / totalTrades;
  const lossProb = lossCount / totalTrades;

  const winRate = parseFloat((winProb * 100).toFixed(1));
  const lossRate = parseFloat((lossProb * 100).toFixed(1));

  const avgWin = winCount > 0 ? Math.round(grossProfit / winCount) : 0;
  const avgLoss = lossCount > 0 ? Math.round(grossLoss / lossCount) : 0;
  const avgWinPct = winCount > 0 ? parseFloat((winPctSum / winCount).toFixed(2)) : 0;
  const avgLossPct = lossCount > 0 ? parseFloat((lossPctSum / lossCount).toFixed(2)) : 0;

  // Payoff Ratio (Reward/Risk thực tế) & Profit Factor: null biểu thị ∞ (khi không có lệnh thua nhưng có lãi)
  const payoffRatio = avgLoss > 0
    ? parseFloat((avgWin / avgLoss).toFixed(2))
    : (avgWin > 0 ? null : 0);

  const profitFactor = grossLoss > 0
    ? parseFloat((grossProfit / grossLoss).toFixed(2))
    : (grossProfit > 0 ? null : 0);

  // Expectancy = Win% * AvgWin - Loss% * AvgLoss
  const expectancyVnd = Math.round((winProb * avgWin) - (lossProb * avgLoss));
  const expectancyPct = parseFloat(((winProb * avgWinPct) - (lossProb * avgLossPct)).toFixed(2));

  // Chuỗi thắng/thua liên tiếp theo thứ tự thời gian
  const chrono = [...list].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  let curWin = 0;
  let curLoss = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;
  for (const t of chrono) {
    const pl = Number(t.profitLoss || 0);
    if (pl > 0) {
      curWin += 1;
      curLoss = 0;
      if (curWin > maxWinStreak) maxWinStreak = curWin;
    } else if (pl < 0) {
      curLoss += 1;
      curWin = 0;
      if (curLoss > maxLossStreak) maxLossStreak = curLoss;
    } else {
      curWin = 0;
      curLoss = 0;
    }
  }

  let edgeTier = 'weak';
  let edgeLabel = 'Âm kỳ vọng';
  if ((profitFactor === null && grossProfit > 0) || (profitFactor != null && profitFactor >= 2.0 && expectancyVnd > 0)) {
    edgeTier = 'excellent';
    edgeLabel = 'Lợi thế xuất sắc';
  } else if (profitFactor != null && profitFactor >= 1.25 && expectancyVnd > 0) {
    edgeTier = 'good';
    edgeLabel = 'Lợi thế dương';
  } else if (profitFactor != null && profitFactor >= 0.95) {
    edgeTier = 'neutral';
    edgeLabel = 'Gần hòa vốn';
  }

  return {
    totalTrades,
    winCount,
    lossCount,
    evenCount,
    winRate,
    lossRate,
    grossProfit: Math.round(grossProfit),
    grossLoss: Math.round(grossLoss),
    netProfit: Math.round(netProfit),
    avgWin,
    avgLoss,
    avgWinPct,
    avgLossPct,
    payoffRatio,
    profitFactor,
    expectancyVnd,
    expectancyPct,
    maxWinStreak,
    maxLossStreak,
    bestTrade,
    worstTrade,
    edgeTier,
    edgeLabel,
  };
}

/**
 * Động cơ Phân Tích Win Rate, Profit Factor & Expectancy
 * Chia theo 3 chiều: Chiến lược (Tag), Nhóm ngành (Sector) và Tháng (YYYY-MM).
 */
export function computeTradeExpectancyAnalytics({
  buyOrders = [],
  sellOrders = [],
  fundamentalsMap = {},
} = {}) {
  const buyMap = new Map();
  (buyOrders || []).forEach(b => buyMap.set(b.id, b));

  const rawTags = Array.isArray(DISCIPLINE_TAGS)
    ? DISCIPLINE_TAGS
    : (DISCIPLINE_TAGS && typeof DISCIPLINE_TAGS === 'object'
        ? Object.values(DISCIPLINE_TAGS)
        : []);
  const disciplineTagNames = new Set(rawTags.map(t => t?.label || t?.id));

  function resolveStrategyTag(sellOrder) {
    if (sellOrder.tags && sellOrder.tags.length > 0) {
      const strat = sellOrder.tags.find(t => !disciplineTagNames.has(t));
      if (strat) return strat;
    }
    if (sellOrder.matchedLots && sellOrder.matchedLots.length > 0) {
      for (const m of sellOrder.matchedLots) {
        const parent = buyMap.get(m.buyOrderId);
        if (parent?.tags && parent.tags.length > 0) {
          const strat = parent.tags.find(t => !disciplineTagNames.has(t));
          if (strat) return strat;
        }
      }
    }
    if (sellOrder.tags && sellOrder.tags.length > 0 && sellOrder.tags[0]) {
      return sellOrder.tags[0];
    }
    return 'Chưa gắn thẻ';
  }

  function resolveSector(sellOrder) {
    const sym = sellOrder.symbol?.toUpperCase();
    const f = sym ? fundamentalsMap?.[sym] : null;
    const raw = f?.sector || f?.industry || f?.profile?.sector || f?.overview?.sector;
    return raw && String(raw).trim() ? String(raw).trim() : 'Khác / Chưa phân ngành';
  }

  function resolveMonth(sellOrder) {
    const d = sellOrder.date ? String(sellOrder.date).slice(0, 7) : '';
    return /^\d{4}-\d{2}$/.test(d) ? d : 'Không rõ';
  }

  function formatMonthLabel(key) {
    if (!/^\d{4}-\d{2}$/.test(key)) return key;
    const [y, m] = key.split('-');
    return `T${m}/${y}`;
  }

  const trades = Array.isArray(sellOrders) ? sellOrders : [];
  const overall = computeTradeBucketStats(trades);

  const strategyBuckets = new Map();
  const sectorBuckets = new Map();
  const monthBuckets = new Map();
  const disciplineBuckets = new Map();

  for (const s of trades) {
    const tag = resolveStrategyTag(s);
    const sector = resolveSector(s);
    const month = resolveMonth(s);
    const discTag = (s.tags || []).find(t => disciplineTagNames.has(t)) || 'Không gắn kỷ luật';

    if (!strategyBuckets.has(tag)) strategyBuckets.set(tag, []);
    strategyBuckets.get(tag).push(s);

    if (!sectorBuckets.has(sector)) sectorBuckets.set(sector, []);
    sectorBuckets.get(sector).push(s);

    if (!monthBuckets.has(month)) monthBuckets.set(month, []);
    monthBuckets.get(month).push(s);

    if (!disciplineBuckets.has(discTag)) disciplineBuckets.set(discTag, []);
    disciplineBuckets.get(discTag).push(s);
  }

  const byStrategy = Array.from(strategyBuckets.entries())
    .map(([key, bucket]) => ({
      key,
      label: key,
      symbols: Array.from(new Set(bucket.map(t => t.symbol).filter(Boolean))),
      ...computeTradeBucketStats(bucket),
    }))
    .sort((a, b) => b.netProfit - a.netProfit);

  const bySector = Array.from(sectorBuckets.entries())
    .map(([key, bucket]) => ({
      key,
      label: key,
      symbols: Array.from(new Set(bucket.map(t => t.symbol).filter(Boolean))),
      ...computeTradeBucketStats(bucket),
    }))
    .sort((a, b) => b.netProfit - a.netProfit);

  const byMonth = Array.from(monthBuckets.entries())
    .map(([key, bucket]) => ({
      key,
      label: formatMonthLabel(key),
      symbols: Array.from(new Set(bucket.map(t => t.symbol).filter(Boolean))),
      ...computeTradeBucketStats(bucket),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));

  const byDiscipline = Array.from(disciplineBuckets.entries())
    .map(([key, bucket]) => ({
      key,
      label: key,
      symbols: Array.from(new Set(bucket.map(t => t.symbol).filter(Boolean))),
      ...computeTradeBucketStats(bucket),
    }))
    .sort((a, b) => b.netProfit - a.netProfit);

  return {
    overall,
    byStrategy,
    bySector,
    byMonth,
    byDiscipline,
  };
}
