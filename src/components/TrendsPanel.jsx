import { CATEGORY_EMOJI } from '../config';
import { formatDate, formatMoney } from '../utils';
import Icon from './Icon';

const round2 = (value) => Math.round(Number(value) * 100) / 100;

export default function TrendsPanel({ sessions, week, summary, previousSummary }) {
  const total = Number(summary?.total) || 0;
  const previousTotal = Number(previousSummary?.total) || 0;
  const hasPrevious = Boolean(previousSummary);
  const change = hasPrevious ? round2(total - previousTotal) : null;
  const changePercent =
    hasPrevious && previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 100) : null;

  const monthPrefix = week?.week_start?.slice(0, 7) || '';
  const monthWeeks = sessions.filter((session) => session.week_start?.startsWith(monthPrefix));
  const monthlyTotal = round2(
    monthWeeks.reduce((sum, session) => sum + (Number(session.total) || 0), 0),
  );

  const spendingDays = summary?.daily?.length || 0;
  const perDay = spendingDays ? round2(total / spendingDays) : 0;

  const previousCategories = new Map(
    (previousSummary?.categories || []).map((category) => [category.category, Number(category.total) || 0]),
  );
  const categoryTrends = (summary?.categories || []).slice(0, 4).map((category) => ({
    ...category,
    delta: round2(Number(category.total) - (previousCategories.get(category.category) || 0)),
  }));

  const changeLabel =
    change === null
      ? 'No previous week yet'
      : `${change >= 0 ? '+' : '−'}${formatMoney(Math.abs(change))}`;
  const changeHint =
    changePercent === null
      ? hasPrevious
        ? 'Compared with last week'
        : 'Add another week to compare'
      : `${changePercent >= 0 ? '+' : ''}${changePercent}% vs last week`;

  return (
    <section className="panel trends-panel">
      <div className="panel-head">
        <div>
          <h2>Trends</h2>
          <p>Little patterns across your weeks</p>
        </div>
        <span className="panel-badge"><Icon name="trend" size={14} /> Insights</span>
      </div>

      <div className="trend-grid">
        <div className="trend-card">
          <span className="trend-label">Week-over-week</span>
          <strong className={`trend-value ${change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}`}>
            {changeLabel}
          </strong>
          <span className="trend-hint">{changeHint}</span>
        </div>
        <div className="trend-card">
          <span className="trend-label">This month so far</span>
          <strong className="trend-value">{formatMoney(monthlyTotal)}</strong>
          <span className="trend-hint">
            {monthWeeks.length} {monthWeeks.length === 1 ? 'week' : 'weeks'} in{' '}
            {week ? formatDate(`${week.week_start}`, { month: 'long', year: 'numeric' }) : 'this month'}
          </span>
        </div>
        <div className="trend-card">
          <span className="trend-label">Per spending day</span>
          <strong className="trend-value">{formatMoney(perDay)}</strong>
          <span className="trend-hint">
            {spendingDays ? `across ${spendingDays} ${spendingDays === 1 ? 'day' : 'days'}` : 'nothing logged yet'}
          </span>
        </div>
      </div>

      <div className="trend-category-wrap">
        <div className="trend-subhead">
          <h3>Category movement</h3>
          <span>vs last week</span>
        </div>
        {categoryTrends.length === 0 ? (
          <p className="panel-empty">Categories will appear once you log an expense.</p>
        ) : (
          <div className="trend-category-list">
            {categoryTrends.map((category) => (
              <div className="trend-category-row" key={category.category}>
                <span className="trend-category-emoji">
                  {CATEGORY_EMOJI[category.category] || '✨'}
                </span>
                <span className="trend-category-name">{category.category}</span>
                <strong>{formatMoney(category.total)}</strong>
                <span
                  className={`trend-delta ${category.delta > 0 ? 'is-up' : category.delta < 0 ? 'is-down' : ''}`}
                >
                  {!hasPrevious
                    ? '—'
                    : `${category.delta >= 0 ? '+' : '−'}${formatMoney(Math.abs(category.delta))}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
