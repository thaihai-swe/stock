/**
 * Động cơ tính toán Kế Hoạch DCA (1 lần & Mua gom đa tầng Grid Pyramiding)
 * Tách thuần toán học ra khỏi UI component để dễ kiểm thử và tái sử dụng.
 */

export function computeSingleStepDca({
  currentQty = 0,
  currentTotalCost = 0,
  currentAvgCost = 0,
  currentBreakEven = 0,
  plannedQty = 0,
  plannedPrice = 0,
  feePct = 0,
} = {}) {
  const safeQty = Math.max(0, Number(plannedQty) || 0);
  const safePrice = Math.max(0, Number(plannedPrice) || 0);
  const parsedFee = Number(feePct);
  const safeFeePct = Number.isFinite(parsedFee) && parsedFee >= 0 ? parsedFee : 0;

  const additionalGross = safeQty * safePrice;
  const additionalFee = additionalGross * (safeFeePct / 100);
  const additionalTotalCost = Math.round(additionalGross + additionalFee);

  const simulatedQty = currentQty + safeQty;
  const simulatedTotalCost = currentTotalCost + additionalTotalCost;
  const simulatedAvgCost = simulatedQty > 0 ? simulatedTotalCost / simulatedQty : 0;
  // Giá hòa vốn sau thuế bán CK 0.1% (phí môi giới mặc định 0%)
  const simulatedBreakEven = simulatedAvgCost > 0 ? Math.round(simulatedAvgCost / 0.999) : 0;

  const costReduction = currentAvgCost - simulatedAvgCost;
  const costReductionPct = currentAvgCost > 0 ? ((costReduction / currentAvgCost) * 100).toFixed(2) : 0;
  const breakEvenReduction = currentBreakEven - simulatedBreakEven;
  const reqGainFromPlanned = safePrice > 0
    ? (((simulatedBreakEven - safePrice) / safePrice) * 100).toFixed(2)
    : 0;

  return {
    plannedQty: safeQty,
    plannedPrice: safePrice,
    plannedFeePercent: safeFeePct,
    additionalGross,
    additionalFee,
    additionalTotalCost,
    simulatedQty,
    simulatedTotalCost,
    simulatedAvgCost,
    simulatedBreakEven,
    costReduction,
    costReductionPct,
    breakEvenReduction,
    reqGainFromPlanned,
  };
}

export function computeMultiStepDcaGrid({
  basePriceVnd = 0,
  stepDropPct = 3,
  totalSteps = 20,
  baseLot = 100,
  volumeStrategy = 'cluster3',
  initialQty = 0,
  initialTotalCost = 0,
  initialAvgCost = 0,
} = {}) {
  const P0 = Math.max(0, Number(basePriceVnd) || 0);
  const stepDropRate = Math.max(0, Number(stepDropPct) || 0) / 100;
  const steps = Math.min(30, Math.max(2, parseInt(totalSteps, 10) || 20));
  const lot = Math.max(1, parseInt(baseLot, 10) || 100);

  if (P0 <= 0 || stepDropRate <= 0) {
    return {
      rows: [],
      newCampaignShares: 0,
      newCampaignCapital: 0,
      finalTotalShares: initialQty,
      finalTotalCapital: initialTotalCost,
      finalAvgCost: initialAvgCost,
      finalDiscountPct: '0',
      finalReqGain: '0',
      lastStepPrice: P0,
    };
  }

  let cumVol = initialQty;
  let cumCost = initialTotalCost;
  const rows = [];

  for (let i = 1; i <= steps; i++) {
    const dropRatio = (i - 1) * stepDropRate;
    const dropPercentText = (dropRatio * 100).toFixed(1).replace(/\.0$/, '');
    const price = Math.max(100, Math.round(P0 * (1 - dropRatio)));

    let vol = lot;
    let clusterIndex = 0;
    if (volumeStrategy === 'cluster3') {
      clusterIndex = Math.floor((i - 1) / 3);
      vol = lot * Math.pow(2, clusterIndex);
    } else if (volumeStrategy === 'linear') {
      clusterIndex = i - 1;
      vol = lot * i;
    } else if (volumeStrategy === 'martingale') {
      clusterIndex = i - 1;
      vol = lot * Math.pow(2, i - 1);
    } else {
      clusterIndex = 0;
      vol = lot;
    }

    const stepCost = vol * price;
    cumVol += vol;
    cumCost += stepCost;
    const avgCost = cumVol > 0 ? Math.round(cumCost / cumVol) : 0;

    const marketVal = cumVol * price;
    const pnl = marketVal - cumCost;
    const pnlPct = cumCost > 0 ? ((pnl / cumCost) * 100).toFixed(1) : '0';

    const breakEvenPrice = avgCost > 0 ? Math.round(avgCost / 0.999) : 0;
    const reqGainPct = price > 0 ? (((breakEvenPrice - price) / price) * 100).toFixed(1) : '0';

    const baselineCost = initialAvgCost > 0 ? initialAvgCost : P0;
    const costDiscountPct = baselineCost > 0 ? (((baselineCost - avgCost) / baselineCost) * 100).toFixed(1) : '0';

    rows.push({
      step: i,
      clusterIndex,
      dropRatio,
      dropPercentText: dropRatio === 0 ? '0%' : `-${dropPercentText}%`,
      price,
      vol,
      cost: stepCost,
      cumVol,
      cumCost,
      marketVal,
      pnl,
      pnlPct,
      avgCost,
      breakEvenPrice,
      reqGainPct,
      costDiscountPct,
    });
  }

  const newCampaignShares = rows.reduce((s, r) => s + r.vol, 0);
  const newCampaignCapital = rows.reduce((s, r) => s + r.cost, 0);
  const lastRow = rows[rows.length - 1] || null;

  return {
    rows,
    newCampaignShares,
    newCampaignCapital,
    finalTotalShares: lastRow ? lastRow.cumVol : initialQty,
    finalTotalCapital: lastRow ? lastRow.cumCost : initialTotalCost,
    finalAvgCost: lastRow ? lastRow.avgCost : initialAvgCost,
    finalDiscountPct: lastRow ? lastRow.costDiscountPct : '0',
    finalReqGain: lastRow ? lastRow.reqGainPct : '0',
    lastStepPrice: lastRow ? lastRow.price : P0,
  };
}
