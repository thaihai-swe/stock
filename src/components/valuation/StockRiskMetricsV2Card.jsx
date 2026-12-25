import { Activity, AlertTriangle, ShieldAlert, TrendingDown } from 'lucide-react';
import { Badge, Card, Metric } from '../../shared/ui/index.js';

function ratingTone(label) {
  if (!label) return 'neutral';
  const s = String(label).toLowerCase();
  if (s.includes('thấp') || s.includes('an toàn') || s.includes('tốt') || s.includes('xuất sắc')) return 'positive';
  if (s.includes('cao') || s.includes('nguy hiểm') || s.includes('yếu') || s.includes('kém')) return 'negative';
  return 'info';
}

export default function StockRiskMetricsV2Card({ riskMetrics, symbol }) {
  if (!riskMetrics) return null;

  const {
    annualizedVolatility,
    dailyVolatility,
    maxDrawdown,
    var95,
    sharpeRatio,
    sortinoRatio,
    beta,
    riskFreeRate,
    ratings = {},
  } = riskMetrics;

  return (
    <Card
      title={`Thước Đo Rủi Ro Thị Giá — ${symbol}`}
      subtitle={`Đo lường biến động, sụt giảm từ đỉnh 52W, VaR 95% & tỷ số Sharpe/Sortino (TPCP 10Y: ${riskFreeRate != null ? `${riskFreeRate}%` : '—'})`}
      icon={ShieldAlert}
      badge={
        beta != null ? (
          <Badge tone={beta > 1.2 ? 'negative' : beta < 0.85 ? 'positive' : 'info'}>
            Beta {Number(beta).toFixed(2)}
          </Badge>
        ) : null
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Metric
          label="Biến Động Hàng Năm (Vol)"
          value={annualizedVolatility != null ? `${annualizedVolatility}%` : '—'}
          delta={ratings.volatility || null}
          deltaTone={ratingTone(ratings.volatility)}
          subtext={dailyVolatility != null ? `Biến động ngày: ±${dailyVolatility}%` : 'Độ lệch chuẩn lợi suất năm'}
          icon={Activity}
        />

        <Metric
          label="Sụt Giảm Từ Đỉnh (MDD)"
          value={maxDrawdown != null ? `-${Math.abs(maxDrawdown)}%` : '—'}
          delta={ratings.drawdown || null}
          deltaTone={ratingTone(ratings.drawdown)}
          subtext="Mức điều chỉnh sâu nhất từ đỉnh 52W"
          icon={TrendingDown}
        />

        <Metric
          label="Rủi Ro Ngắn Hạn (VaR 95%)"
          value={var95 != null ? `-${Math.abs(var95)}%` : '—'}
          delta="1 phiên (độ tin cậy 95%)"
          deltaTone={Math.abs(var95 || 0) >= 4 ? 'negative' : 'neutral'}
          subtext="Mức lỗ tối đa dự kiến trong ngày xấu"
          icon={AlertTriangle}
        />

        <Metric
          label="Hiệu Quả Rủi Ro (Sharpe)"
          value={sharpeRatio != null ? Number(sharpeRatio).toFixed(2) : '—'}
          delta={sortinoRatio != null ? `Sortino ${Number(sortinoRatio).toFixed(2)}` : null}
          deltaTone={sharpeRatio >= 1 ? 'positive' : sharpeRatio < 0 ? 'negative' : 'info'}
          subtext={ratings.sharpe || 'Lợi suất vượt trội trên mỗi đơn vị rủi ro'}
        />
      </div>
    </Card>
  );
}
