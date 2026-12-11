import {
  DEFAULT_BANK_INTEREST_RATE,
  VNINDEX_VOLATILITY,
  SHARPE_BRACKETS,
  DOWNSIDE_DEVIATION_PARAMS,
} from '../constants.js';
import {
  computeTotalHoldingCost,
  computePortfolioCapitalMetrics,
} from './capitalMetrics.js';
/**
 * Tính toán Bộ Chỉ Số Sharpe & Sortino Đo Lường Tỷ Suất Sinh Lời Vượt Trội / Rủi Ro
 * @param {Array} buyOrders
 * @param {Array} sellOrders
 * @param {Array} portfolio
 * @param {Array} dividends
 * @param {Object} marketPrices
 * @param {Object} fundamentalsMap
 * @param {Number} riskFreeRate - Lãi suất phi rủi ro / tiền gửi (mặc định 5.0%/năm)
 */
export function computeRiskAdjustedRatios(
  buyOrders = [],
  sellOrders = [],
  portfolio = [],
  dividends = [],
  marketPrices = {},
  fundamentalsMap = {},
  riskFreeRate = DEFAULT_BANK_INTEREST_RATE
) {
  const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
  const portfolioCapital = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    holdingCost,
  });
  const totalInvested = portfolioCapital.peakNetCapital;
  if (totalInvested <= 0) {
    return {
      sharpe: 0,
      sortino: 0,
      annualizedReturn: 0,
      portfolioVolatility: 0,
      downsideDeviation: 0,
      ratingText: 'Chưa đủ dữ liệu',
      ratingColor: 'text-gray-400',
      riskFreeRate,
    };
  }

  const realizedPL = sellOrders.reduce((s, o) => s + (o.profitLoss || 0), 0);
  const totalMarketVal = portfolio.reduce((s, p) => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost;
    return s + (p.totalQty * curP);
  }, 0);
  const unrealizedPL = totalMarketVal - holdingCost;
  const cashDividends = (dividends || []).filter(d => d.type === 'CASH').reduce((s, d) => s + (d.netAmount || 0), 0);
  const totalCumulativePL = realizedPL + unrealizedPL + cashDividends;
  const roiPct = (totalCumulativePL / totalInvested) * 100;

  // Xác định khoảng thời gian đầu tư
  const dates = buyOrders.map(b => b.date).filter(Boolean).sort();
  const firstDate = dates[0] ? new Date(dates[0]) : new Date();
  const diffDays = Math.max(1, Math.round((new Date().getTime() - firstDate.getTime()) / (1000 * 86400)));
  const holdingYears = Math.max(diffDays / 365, 0.08); // Tối thiểu ~1 tháng

  // Tỷ suất sinh lời hàng năm (Annualized Return)
  let annualizedReturn = 0;
  if (holdingYears >= 1) {
    const totalReturnFactor = 1 + (totalCumulativePL / totalInvested);
    if (totalReturnFactor > 0) {
      annualizedReturn = (Math.pow(totalReturnFactor, 1 / holdingYears) - 1) * 100;
    } else {
      annualizedReturn = -100;
    }
  } else {
    annualizedReturn = (roiPct / holdingYears);
  }
  // Giới hạn biên độ hiển thị hợp lý
  annualizedReturn = Math.max(-100, Math.min(annualizedReturn, 500));

  // Tính độ biến động danh mục (Portfolio Volatility - Sigma)
  let weightedBeta = 0;
  let validBetaWeight = 0;
  portfolio.forEach(p => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost;
    const val = p.totalQty * curP;
    const beta = fundamentalsMap[p.symbol]?.technicals?.beta;
    if (beta != null && !isNaN(beta)) {
      weightedBeta += val * beta;
      validBetaWeight += val;
    }
  });

  const avgBeta = validBetaWeight > 0 ? (weightedBeta / validBetaWeight) : 1.0;
  // Biến động chuẩn VN-Index
  let portfolioVolatility = Math.max(5.0, avgBeta * VNINDEX_VOLATILITY);

  // Tính độ lệch chuẩn giảm (Downside Deviation) cho Sortino
  // Dựa trên tỷ lệ lệnh lỗ
  const lossTrades = sellOrders.filter(s => (s.profitLoss || 0) < 0);
  const lossRatio = sellOrders.length > 0
    ? (lossTrades.length / sellOrders.length)
    : (DOWNSIDE_DEVIATION_PARAMS.defaultLossRatio ?? 0.3);
  let downsideDeviation = Math.max(
    DOWNSIDE_DEVIATION_PARAMS.minDownsideFloor ?? 3.0,
    portfolioVolatility * Math.sqrt(Math.max(DOWNSIDE_DEVIATION_PARAMS.minLossRatioFloor ?? 0.15, lossRatio))
  );

  // Sharpe Ratio = (R_p - R_f) / Sigma
  const excessReturn = annualizedReturn - riskFreeRate;
  const sharpe = parseFloat((excessReturn / portfolioVolatility).toFixed(2));

  // Sortino Ratio = (R_p - R_f) / Downside Sigma
  const sortino = parseFloat((excessReturn / downsideDeviation).toFixed(2));

  // Xếp hạng chất lượng đầu tư theo thang điểm từ cấu hình
  let ratingText = 'Chưa đủ dữ liệu';
  let ratingColor = 'text-gray-400';

  const brackets = Array.isArray(SHARPE_BRACKETS)
    ? SHARPE_BRACKETS
    : (SHARPE_BRACKETS && typeof SHARPE_BRACKETS === 'object'
        ? Object.values(SHARPE_BRACKETS)
        : []);

  for (const b of brackets) {
    const minVal = b?.minSharpe ?? b?.min ?? -999;
    if (sharpe >= minVal) {
      ratingText = b?.text ?? b?.label ?? 'Chưa đủ dữ liệu';
      ratingColor = b?.color ?? 'text-gray-400';
      break;
    }
  }

  return {
    sharpe,
    sortino,
    annualizedReturn: parseFloat(annualizedReturn.toFixed(1)),
    portfolioVolatility: parseFloat(portfolioVolatility.toFixed(1)),
    downsideDeviation: parseFloat(downsideDeviation.toFixed(1)),
    ratingText,
    ratingColor,
    riskFreeRate,
  };
}

/**
 * Phân Tích Chi Phí Cơ Hội (Opportunity Cost vs Lãi Suất Tiết Kiệm Ngân Hàng)
 * @param {Array} buyOrders
 * @param {Number} totalCumulativePL
 * @param {Number} bankRate - Lãi suất gửi tiết kiệm %/năm (mặc định theo cấu hình)
 */
export function computeOpportunityCost(
  buyOrders = [],
  totalCumulativePL = 0,
  bankRate = DEFAULT_BANK_INTEREST_RATE,
  sellOrders = [],
  dividends = []
) {
  if (!buyOrders || buyOrders.length === 0) {
    return {
      totalSimulatedInterest: 0,
      alphaCash: 0,
      alphaPct: 0,
      bankRoiPct: 0,
      stockRoiPct: 0,
      outperformed: false,
      totalInvested: 0,
      holdingDaysAvg: 0,
      bankRate,
    };
  }

  const now = new Date();
  let grossBuyVolume = 0;
  let grossWeightedDays = 0;

  buyOrders.forEach(b => {
    const cost = b.totalCost || (b.quantity * b.price);
    if (!cost || cost <= 0) return;
    grossBuyVolume += cost;

    let buyDate = b.date ? new Date(b.date) : now;
    if (isNaN(buyDate.getTime())) buyDate = now;
    const days = Math.max(1, Math.floor((now.getTime() - buyDate.getTime()) / (1000 * 86400)));
    grossWeightedDays += days * cost;
  });

  // Dùng Vốn thực tối đa (Peak Net Capital) để không tính trùng lãi tiết kiệm khi đảo hàng xoay vòng vốn
  const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
  const portfolioCapital = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    holdingCost,
  });
  const totalInvested = portfolioCapital.peakNetCapital > 0 ? portfolioCapital.peakNetCapital : grossBuyVolume;
  const holdingDaysAvg = grossBuyVolume > 0 ? Math.round(grossWeightedDays / grossBuyVolume) : 0;

  // Lãi tiết kiệm giả định trên vốn thực tối đa trong khoảng thời gian bình quân
  const totalSimulatedInterest = totalInvested * (bankRate / 100) * (holdingDaysAvg / 365);
  const alphaCash = totalCumulativePL - totalSimulatedInterest;
  const stockRoiPct = totalInvested > 0 ? parseFloat(((totalCumulativePL / totalInvested) * 100).toFixed(2)) : 0;
  const bankRoiPct = totalInvested > 0 ? parseFloat(((totalSimulatedInterest / totalInvested) * 100).toFixed(2)) : 0;
  const alphaPct = parseFloat((stockRoiPct - bankRoiPct).toFixed(2));
  const outperformed = alphaCash >= 0;

  return {
    totalSimulatedInterest: Math.round(totalSimulatedInterest),
    alphaCash: Math.round(alphaCash),
    alphaPct,
    bankRoiPct,
    stockRoiPct,
    outperformed,
    totalInvested,
    holdingDaysAvg,
    bankRate,
  };
}
