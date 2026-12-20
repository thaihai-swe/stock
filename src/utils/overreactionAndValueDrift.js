/**
 * 1. Bộ Quét "Bán Tháo Quá Đà Trên Doanh Nghiệp Tốt" (Overreaction Scanner)
 * 2. Biểu Đồ Biến Động Giá Trị Nội Tại Theo Thời Gian (Price vs Fair Value Drift)
 *
 * 100% tính toán trên dữ liệu thật từ fundamentals_cache.json và data/financials/<MÃ>.json.
 */

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round1(v) {
  return Math.round((Number(v) || 0) * 10) / 10;
}

function medianOf(arr = []) {
  const valid = arr.map(Number).filter(v => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

/**
 * 1. OVERREACTION SCANNER
 * Tìm các cổ phiếu giảm sâu từ đỉnh 52 tuần nhưng LNST vẫn tăng trưởng dương, ROE tốt và có Biên an toàn.
 */
export function scanOverreactionOpportunities(
  stocks = [],
  {
    minDrawdownPct = 15, // VD: 15 nghĩa là giảm >= 15% từ đỉnh 52W (drawdown <= -15%)
    requirePositiveEarnings = true,
    minRoe = 0,
    minMos = -999,
  } = {}
) {
  const evaluated = (stocks || [])
    .filter(s => s.drawdownFrom52wHighPct !== null && s.drawdownFrom52wHighPct !== undefined)
    .map(s => {
      const dd = Number(s.drawdownFrom52wHighPct); // số âm, vd -24.5
      const absDd = Math.max(0, -dd);
      const earnG = s.earningsGrowthYoYPct;
      const roe = s.roe;
      const mos = s.marginOfSafety;

      // Chấm điểm Overreaction (0-100):
      // - Độ sâu giảm giá từ đỉnh 52W (tối đa 35đ)
      // - Tăng trưởng LNST dương (tối đa 30đ)
      // - Biên an toàn định giá MoS (tối đa 20đ)
      // - Chất lượng sinh lời ROE (tối đa 15đ)
      const ddScore = Math.min(35, Math.round((absDd / 35) * 35));
      const earnScore = earnG === null
        ? 8
        : earnG >= 20
          ? 30
          : earnG >= 10
            ? 24
            : earnG > 0
              ? 18
              : 0;
      const mosScore = mos === null
        ? 5
        : mos >= 25
          ? 20
          : mos >= 15
            ? 15
            : mos >= 5
              ? 10
              : 0;
      const roeScore = roe === null
        ? 5
        : roe >= 18
          ? 15
          : roe >= 12
            ? 11
            : roe >= 8
              ? 6
              : 0;

      const overreactionScore = Math.min(100, ddScore + earnScore + mosScore + roeScore);

      let signal;
      if (absDd >= 15 && (earnG === null || earnG > 0) && (mos === null || mos >= 10)) {
        signal = {
          code: 'HIGH_OVERREACTION',
          label: '🎯 Bán Tháo Quá Đà',
          badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
        };
      } else if (absDd >= 15 && earnG !== null && earnG < 0) {
        signal = {
          code: 'FUNDAMENTAL_DRAG',
          label: '⚠️ Giảm Có Lý Do (LN âm)',
          badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
        };
      } else if (absDd >= 10 && ((earnG !== null && earnG > 0) || (mos !== null && mos >= 15))) {
        signal = {
          code: 'WATCH_DIP',
          label: '🟡 Chiết Khấu Theo Dõi',
          badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
        };
      } else {
        signal = {
          code: 'NORMAL',
          label: '⚪ Chưa Đủ Chiết Khấu',
          badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
        };
      }

      return {
        ...s,
        absDrawdownPct: round1(absDd),
        overreactionScore,
        signal,
      };
    });

  const filtered = evaluated
    .filter(s => {
      if (s.absDrawdownPct < minDrawdownPct) return false;
      if (requirePositiveEarnings && (s.earningsGrowthYoYPct === null || s.earningsGrowthYoYPct <= 0)) return false;
      if (minRoe > 0 && (s.roe === null || s.roe < minRoe)) return false;
      if (minMos > -999 && (s.marginOfSafety === null || s.marginOfSafety < minMos)) return false;
      return true;
    })
    .sort((a, b) => b.overreactionScore - a.overreactionScore);

  return {
    items: filtered,
    stats: {
      totalScanned: evaluated.length,
      highOverreactionCount: evaluated.filter(s => s.signal.code === 'HIGH_OVERREACTION').length,
      fundamentalDragCount: evaluated.filter(s => s.signal.code === 'FUNDAMENTAL_DRAG').length,
      topCandidate: filtered[0] || null,
    },
  };
}

/**
 * 2. BIỂU ĐỒ BIẾN ĐỘNG GIÁ TRỊ NỘI TẠI THEO THỜI GIAN (PRICE vs FAIR VALUE DRIFT)
 * Dựng chuỗi nhiều năm từ BCTC kiểm toán (`yearly`) + điểm `Hiện tại`:
 * - Thị giá lịch sử năm t: suy ra từ EPS_t × PE_t (hoặc BVPS_t × PB_t)
 * - Giá trị nội tại chuẩn hóa năm t: 50% (EPS_t × Median P/E) + 50% (BVPS_t × Median P/B)
 * - Điểm hiện tại: Thị giá hiện tại vs Consensus Fair Value (10 mô hình)
 */
export function buildPriceVsFairValueDrift({
  financials = null,
  historicalBands = null,
  currentPrice = 0,
  consensusFairValue = 0,
} = {}) {
  const yearly = Array.isArray(financials?.yearly)
    ? [...financials.yearly]
        .filter(y => y && (y.year || y.period))
        .map(y => ({ ...y, year: String(y.year || y.period) }))
        .sort((a, b) => a.year.localeCompare(b.year))
    : [];

  const medianPe =
    Number(historicalBands?.peBand?.p50 || 0) ||
    medianOf(yearly.map(y => y.pe));
  const medianPb =
    Number(historicalBands?.pbBand?.p50 || 0) ||
    medianOf(yearly.map(y => y.pb));

  const series = [];

  for (const y of yearly) {
    const eps = num(y.eps);
    const bvps = num(y.bvps);
    const pe = num(y.pe);
    const pb = num(y.pb);

    const priceFromPe = eps > 0 && pe > 0 ? eps * pe : 0;
    const priceFromPb = bvps > 0 && pb > 0 ? bvps * pb : 0;
    const impliedPrice = priceFromPe > 0 && priceFromPb > 0
      ? Math.round((priceFromPe + priceFromPb) / 2)
      : Math.round(priceFromPe || priceFromPb);

    const fvFromPe = eps > 0 && medianPe > 0 ? eps * medianPe : 0;
    const fvFromPb = bvps > 0 && medianPb > 0 ? bvps * medianPb : 0;
    const normFairValue = fvFromPe > 0 && fvFromPb > 0
      ? Math.round((fvFromPe + fvFromPb) / 2)
      : Math.round(fvFromPe || fvFromPb);

    if (impliedPrice > 0 && normFairValue > 0) {
      const gapPct = round1(((normFairValue - impliedPrice) / normFairValue) * 100);
      series.push({
        label: y.year,
        price: impliedPrice,
        fairValue: normFairValue,
        gapPct, // Dương = Thị giá thấp hơn Giá trị nội tại (Rẻ)
        eps: Math.round(eps),
        bvps: Math.round(bvps),
        isCurrent: false,
      });
    }
  }

  // Thêm điểm Hiện tại
  const curP = Math.round(num(currentPrice));
  const curFV = Math.round(num(consensusFairValue || financials?.valuationMultiples?.consensusFairValue));
  if (curP > 0 && curFV > 0) {
    const gapPct = round1(((curFV - curP) / curFV) * 100);
    series.push({
      label: 'Hiện tại',
      price: curP,
      fairValue: curFV,
      gapPct,
      isCurrent: true,
    });
  }

  if (series.length < 2) {
    return {
      hasData: false,
      reason: 'Cần tối thiểu 2 mốc dữ liệu định giá để vẽ biểu đồ dịch chuyển Giá trị nội tại.',
    };
  }

  const first = series[0];
  const last = series[series.length - 1];
  const spans = Math.max(1, series.length - 1);

  const fairValueCagrPct = first.fairValue > 0
    ? round1((Math.pow(last.fairValue / first.fairValue, 1 / spans) - 1) * 100)
    : 0;
  const priceCagrPct = first.price > 0
    ? round1((Math.pow(last.price / first.price, 1 / spans) - 1) * 100)
    : 0;
  const fairValueTotalChangePct = first.fairValue > 0
    ? round1(((last.fairValue - first.fairValue) / first.fairValue) * 100)
    : 0;

  // Chẩn đoán nguyên nhân Rẻ / Đắt
  const curGap = last.gapPct; // > 0 là rẻ (Price < FairValue)
  let diagnosis;

  if (curGap >= 10 && fairValueCagrPct >= 8) {
    diagnosis = {
      code: 'COMPOUNDER_DISCOUNT',
      label: '💎 Rẻ Do Doanh Nghiệp Tiến Bộ',
      color: 'emerald',
      summary: `Giá trị nội tại tăng trưởng +${fairValueCagrPct}%/năm nhưng thị giá tăng chậm hơn (${priceCagrPct >= 0 ? '+' : ''}${priceCagrPct}%/năm), mở ra biên an toàn +${curGap}%. Đây là dạng cơ hội giá trị chất lượng nhất.`,
    };
  } else if (curGap >= 10 && fairValueCagrPct < 8) {
    diagnosis = {
      code: 'PRICE_DROP_DISCOUNT',
      label: '📉 Rẻ Do Giá Thị Trường Giảm',
      color: 'amber',
      summary: `Biên an toàn +${curGap}% chủ yếu đến từ việc thị giá chiết khấu trong khi tốc độ tăng Giá trị nội tại chậm (${fairValueCagrPct}%/năm). Cần kiểm tra chất lượng lợi nhuận để tránh bẫy giá trị.`,
    };
  } else if (curGap <= -15) {
    diagnosis = {
      code: 'MULTIPLE_OVERHEAT',
      label: '🔥 Thị Giá Chạy Xa Giá Trị Thực',
      color: 'rose',
      summary: `Thị giá hiện cao hơn Giá trị nội tại ${Math.abs(curGap)}% (tốc độ tăng giá ${priceCagrPct}%/năm vượt tốc độ tạo giá trị ${fairValueCagrPct}%/năm).`,
    };
  } else {
    diagnosis = {
      code: 'ALIGNED_COMPOUNDER',
      label: '⚖️ Thị Giá Bám Sát Giá Trị Thực',
      color: 'blue',
      summary: `Đường thị giá và đường Giá trị nội tại (CAGR ${fairValueCagrPct >= 0 ? '+' : ''}${fairValueCagrPct}%/năm) đang vận động khá đồng pha quanh mức hợp lý.`,
    };
  }

  return {
    hasData: true,
    series,
    medianPe: round1(medianPe),
    medianPb: round1(medianPb),
    fairValueCagrPct,
    priceCagrPct,
    fairValueTotalChangePct,
    currentGapPct: curGap,
    diagnosis,
  };
}
