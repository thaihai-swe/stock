/**
 * Động Cơ Thước Đo Phân Vị Định Giá Lịch Sử Của Riêng Doanh Nghiệp (Self-Valuation Percentile Engine)
 * - Tính chính xác phân vị lịch sử (0–100%), độ lệch chuẩn (Z-Score) và mức hồi quy về trung vị (Mean-Reversion)
 *   cho P/E và P/B dựa trên chuỗi dữ liệu lịch sử thực tế của chính doanh nghiệp (không so khập khiễng với ngành).
 */

function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

function round1(v) {
  return Math.round((Number(v) || 0) * 10) / 10;
}

/**
 * Xấp xỉ hàm phân phối tích lũy chuẩn (Normal CDF) để quy đổi Z-Score sang phân vị 0–100%
 * khi dữ liệu lịch sử ít điểm hoặc giá trị hiện tại vượt ngoài biên [min, max].
 */
function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

/**
 * Tính phân vị thực nghiệm (0–100) từ mảng giá trị lịch sử đã có, kết hợp mượt với Z-Score ở vùng đuôi.
 */
export function computeEmpiricalPercentile(currentVal, historyValues = [], fallbackBand = null) {
  const cur = Number(currentVal);
  if (!Number.isFinite(cur) || cur <= 0) return null;

  const valid = (historyValues || [])
    .map(Number)
    .filter(v => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);

  // Trường hợp có >= 3 điểm lịch sử thật
  if (valid.length >= 3) {
    const n = valid.length;
    const mean = valid.reduce((s, v) => s + v, 0) / n;
    const variance = valid.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n;
    const std = Math.sqrt(variance);
    const min = valid[0];
    const max = valid[n - 1];
    const mid = Math.floor(n / 2);
    const median = n % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;

    const zScore = std > 1e-6 ? (cur - mean) / std : 0;

    // Nội suy tuyến tính trong [min, max]; nếu vượt biên thì dùng Normal CDF dựa trên Z-Score (kẹp [2, 98])
    let pct;
    if (cur <= min) {
      pct = std > 1e-6 ? Math.max(2, Math.min(18, Math.round(normalCdf(zScore) * 100))) : 5;
    } else if (cur >= max) {
      pct = std > 1e-6 ? Math.max(82, Math.min(98, Math.round(normalCdf(zScore) * 100))) : 95;
    } else {
      // Tìm vị trí nội suy giữa 2 điểm liền kề
      let idx = 0;
      while (idx < n - 1 && valid[idx + 1] < cur) idx += 1;
      const v0 = valid[idx];
      const v1 = valid[idx + 1];
      const frac = v1 > v0 ? (cur - v0) / (v1 - v0) : 0;
      const rank = (idx + frac) / (n - 1);
      pct = Math.round(rank * 100);
    }

    const medianDiffPct = median > 0 ? round1(((median - cur) / cur) * 100) : 0;

    return {
      current: round2(cur),
      percentile: Math.max(0, Math.min(100, pct)),
      cheaperThanPct: Math.max(0, Math.min(100, 100 - pct)),
      zScore: round2(zScore),
      min: round2(min),
      median: round2(median),
      mean: round2(mean),
      max: round2(max),
      std: round2(std),
      sampleSize: n,
      reversionToMedianPct: medianDiffPct,
    };
  }

  // Fallback khi chưa đủ mảng yearly nhưng có dải băng P25 / P50 / P75
  if (fallbackBand && Number(fallbackBand.p50) > 0) {
    const p25 = Number(fallbackBand.p25 || fallbackBand.p50 * 0.8);
    const p50 = Number(fallbackBand.p50);
    const p75 = Number(fallbackBand.p75 || fallbackBand.p50 * 1.2);
    const mean = Number(fallbackBand.mean || p50);
    // IQR = P75 - P25 ≈ 1.349 * sigma
    const iqr = Math.max(0.05, p75 - p25);
    const approxStd = iqr / 1.349;
    const zScore = (cur - mean) / approxStd;
    const pct = Math.max(2, Math.min(98, Math.round(normalCdf(zScore) * 100)));
    const medianDiffPct = p50 > 0 ? round1(((p50 - cur) / cur) * 100) : 0;

    return {
      current: round2(cur),
      percentile: pct,
      cheaperThanPct: 100 - pct,
      zScore: round2(zScore),
      min: round2(Math.max(0.1, p25 * 0.85)),
      median: round2(p50),
      mean: round2(mean),
      max: round2(p75 * 1.15),
      std: round2(approxStd),
      sampleSize: Number(fallbackBand.yearsUsed || 4),
      reversionToMedianPct: medianDiffPct,
    };
  }

  return null;
}

export function classifyPercentileZone(percentile) {
  if (percentile <= 20) {
    return {
      code: 'DEEP_DISCOUNT',
      label: 'Rất Rẻ Lịch Sử',
      color: 'purple',
      badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300',
      description: 'Định giá đang ở vùng đáy lịch sử của chính doanh nghiệp — biên an toàn tự thân rất dày.',
    };
  }
  if (percentile <= 40) {
    return {
      code: 'ATTRACTIVE',
      label: 'Vùng Hấp Dẫn',
      color: 'emerald',
      badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
      description: 'Thấp hơn mặt bằng định giá trung vị quá khứ, thuận lợi cho tích lũy dài hạn.',
    };
  }
  if (percentile <= 60) {
    return {
      code: 'FAIR_MEDIAN',
      label: 'Quanh Trung Vị',
      color: 'blue',
      badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
      description: 'Giao dịch sát mức định giá quen thuộc của doanh nghiệp trong nhiều năm qua.',
    };
  }
  if (percentile <= 80) {
    return {
      code: 'ELEVATED',
      label: 'Vùng Cao Lịch Sử',
      color: 'amber',
      badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
      description: 'Cao hơn phần lớn lịch sử — cần tăng trưởng lợi nhuận vượt kỳ vọng để duy trì mặt bằng giá.',
    };
  }
  return {
    code: 'EXPENSIVE_PEAK',
    label: 'Rất Đắt Lịch Sử',
    color: 'rose',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
    description: 'Đang giao dịch ở vùng đỉnh định giá lịch sử của chính doanh nghiệp — rủi ro điều chỉnh bội số cao.',
  };
}

/**
 * Tính toán toàn bộ Thước Đo Phân Vị Định Giá Lịch Sử cho 1 mã cổ phiếu.
 */
export function computeSelfValuationPercentile({
  financials = null,
  historicalBands = null,
  currentPrice = 0,
  eps = 0,
  bvps = 0,
} = {}) {
  const yearly = Array.isArray(financials?.yearly)
    ? [...financials.yearly].sort((a, b) => String(a.year || '').localeCompare(String(b.year || '')))
    : [];

  const peBand = historicalBands?.peBand || null;
  const pbBand = historicalBands?.pbBand || null;

  const peHistory = yearly
    .filter(y => Number(y.pe) > 0 && Number(y.pe) < 200)
    .map(y => ({ year: String(y.year), value: round2(y.pe) }));

  const pbHistory = yearly
    .filter(y => Number(y.pb) > 0 && Number(y.pb) < 50)
    .map(y => ({ year: String(y.year), value: round2(y.pb) }));

  let curPe = Number(peBand?.current || 0);
  if (curPe <= 0 && currentPrice > 0 && eps > 0) {
    curPe = currentPrice / eps;
  }

  let curPb = Number(pbBand?.current || 0);
  if (curPb <= 0 && currentPrice > 0 && bvps > 0) {
    curPb = currentPrice / bvps;
  }

  const peStats = computeEmpiricalPercentile(
    curPe,
    peHistory.map(x => x.value),
    peBand
  );
  const pbStats = computeEmpiricalPercentile(
    curPb,
    pbHistory.map(x => x.value),
    pbBand
  );

  if (!peStats && !pbStats) {
    return { hasData: false };
  }

  // Điểm phân vị tổng hợp (55% P/E + 45% P/B nếu có đủ cả 2)
  let compositePercentile;
  let compositeReversionPct;
  if (peStats && pbStats) {
    compositePercentile = Math.round(peStats.percentile * 0.55 + pbStats.percentile * 0.45);
    compositeReversionPct = round1(peStats.reversionToMedianPct * 0.55 + pbStats.reversionToMedianPct * 0.45);
  } else if (peStats) {
    compositePercentile = peStats.percentile;
    compositeReversionPct = peStats.reversionToMedianPct;
  } else {
    compositePercentile = pbStats.percentile;
    compositeReversionPct = pbStats.reversionToMedianPct;
  }

  const zone = classifyPercentileZone(compositePercentile);
  const yearsCount = Math.max(
    peStats?.sampleSize || 0,
    pbStats?.sampleSize || 0,
    peHistory.length,
    pbHistory.length
  );

  return {
    hasData: true,
    compositePercentile,
    cheaperThanPct: 100 - compositePercentile,
    compositeReversionPct,
    yearsCount,
    zone,
    pe: peStats ? { ...peStats, history: peHistory } : null,
    pb: pbStats ? { ...pbStats, history: pbHistory } : null,
  };
}
