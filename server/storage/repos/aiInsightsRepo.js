import { db, initDatabase } from '../db.js';

export async function getPortfolioAiInsight(userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: 'SELECT * FROM portfolio_ai_insights WHERE user_id = ? LIMIT 1;',
    args: [userId],
  });
  if (res.rows && res.rows.length > 0) {
    const row = res.rows[0];
    try {
      const parsed = JSON.parse(row.report_json);
      return {
        ...parsed,
        userId: row.user_id,
        updatedAt: row.updated_at,
        healthScore: row.health_score || parsed.healthScore,
        healthVerdict: row.health_verdict || parsed.healthVerdict,
        portfolioBeta: row.portfolio_beta != null ? row.portfolio_beta : parsed.portfolioBeta,
        cashWeightPct: row.cash_weight_pct != null ? row.cash_weight_pct : parsed.cashWeightPct,
        status: row.status || parsed.status || 'success',
      };
    } catch {
      return null;
    }
  }
  return null;
}

export async function savePortfolioAiInsight(userId = 'demo', report = {}) {
  await initDatabase();
  const reportJson = typeof report === 'string' ? report : JSON.stringify(report);
  const healthScore = report.healthScore || 'B+';
  const healthVerdict = report.healthVerdict || '';
  const portfolioBeta = report.portfolioBeta != null ? report.portfolioBeta : 1.0;
  const cashWeightPct = report.cashWeightPct != null ? report.cashWeightPct : 0.0;
  const status = report.status || 'success';
  const updatedAt = report.updatedAt || new Date().toISOString();

  await db.execute({
    sql: `INSERT OR REPLACE INTO portfolio_ai_insights
          (user_id, health_score, health_verdict, portfolio_beta, cash_weight_pct, report_json, status, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    args: [userId, healthScore, healthVerdict, portfolioBeta, cashWeightPct, reportJson, status, updatedAt],
  });
  return true;
}
