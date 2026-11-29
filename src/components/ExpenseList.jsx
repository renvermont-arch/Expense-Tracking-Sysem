import { useMemo, useState } from 'react';
import { CATEGORY_EMOJI } from '../config';
import { formatDate, formatMoney, formatNumber } from '../utils';
import Icon from './Icon';

// The API orders by purchase date, but "most recent addition" means the last
// item the user actually logged, so sort by when the record was created.
const addedAt = (expense) => {
  const value = Date.parse(expense.created_at || '');
  return Number.isNaN(value) ? 0 : value;
};

const byNewest = (a, b) =>
  addedAt(b) - addedAt(a) ||
  String(b.purchased_at || '').localeCompare(String(a.purchased_at || '')) ||
  Number(b.id) - Number(a.id);

const sorters = {
  newest: byNewest,
  'date-desc': (a, b) =>
    String(b.purchased_at || '').localeCompare(String(a.purchased_at || '')) || byNewest(a, b),
  'date-asc': (a, b) =>
    String(a.purchased_at || '').localeCompare(String(b.purchased_at || '')) || byNewest(a, b),
  'amount-desc': (a, b) => Number(b.amount) - Number(a.amount) || byNewest(a, b),
  'amount-asc': (a, b) => Number(a.amount) - Number(b.amount) || byNewest(a, b),
};

// Native content-visibility keeps very long lists cheap without changing
// markup or row heights. It only kicks in for unusually large weeks.
const LARGE_LIST_THRESHOLD = 500;

export default function ExpenseList({ expenses, onEdit, onDelete }) {
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [date, setDate] = useState('all');
  const [sort, setSort] = useState('newest');

  const categoryOptions = useMemo(
    () => [...new Set(expenses.map((expense) => expense.category).filter(Boolean))].sort(),
    [expenses],
  );
  const dateOptions = useMemo(
    () =>
      [...new Set(expenses.map((expense) => expense.purchased_at).filter(Boolean))].sort((a, b) =>
        b.localeCompare(a),
      ),
    [expenses],
  );

  const ordered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = expenses.filter((expense) => {
      if (term && !`${expense.item_name || ''} ${expense.note || ''}`.toLowerCase().includes(term)) {
        return false;
      }
      if (category !== 'all' && expense.category !== category) return false;
      if (date !== 'all' && expense.purchased_at !== date) return false;
      return true;
    });
    return [...filtered].sort(sorters[sort] || byNewest);
  }, [expenses, query, category, date, sort]);

  const hasFilters =
    Boolean(query.trim()) || category !== 'all' || date !== 'all' || sort !== 'newest';
  const visible = hasFilters || showAll ? ordered : ordered.slice(0, 1);
  const hiddenCount = ordered.length - visible.length;
  const groupedByDate = sort !== 'amount-desc' && sort !== 'amount-asc';

  const groups = useMemo(() => {
    if (!visible.length) return [];
    if (!groupedByDate) return [['Sorted by amount', visible]];

    const byDate = new Map();
    visible.forEach((expense) => {
      if (!byDate.has(expense.purchased_at)) byDate.set(expense.purchased_at, []);
      byDate.get(expense.purchased_at).push(expense);
    });
    const entries = [...byDate.entries()];
    entries.sort((a, b) =>
      sort === 'date-asc' ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0]),
    );
    return entries;
  }, [visible, groupedByDate, sort]);

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setDate('all');
    setSort('newest');
  };

  return (
    <section className="panel expense-panel">
      <div className="panel-head">
        <div>
          <h2>Purchases</h2>
          <p>
            {hasFilters
              ? `${ordered.length} matching ${ordered.length === 1 ? 'purchase' : 'purchases'}`
              : showAll
                ? 'Everything you logged this week, newest first'
                : 'Showing your newest purchase'}
          </p>
        </div>
        <span className="panel-badge">{expenses.length} total</span>
      </div>

      {expenses.length === 0 ? (
        <div className="empty-state">
          <div className="empty-illustration">🧺</div>
          <h3>Nothing logged yet</h3>
          <p>Add your first purchase and it will show up right here.</p>
        </div>
      ) : (
        <>
          <div className="purchase-filters">
            <label className="filter-field search-field">
              <Icon name="search" size={16} />
              <span className="sr-only">Search purchases by item or note</span>
              <input
                type="search"
                placeholder="Search purchases…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label className="filter-field">
              <span className="sr-only">Filter by category</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="all">All categories</option>
                {categoryOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span className="sr-only">Filter by date</span>
              <select value={date} onChange={(event) => setDate(event.target.value)}>
                <option value="all">All dates</option>
                {dateOptions.map((option) => (
                  <option key={option} value={option}>
                    {formatDate(option, { month: 'short', day: 'numeric' })}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span className="sr-only">Sort purchases</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="newest">Newest added</option>
                <option value="date-desc">Newest date</option>
                <option value="date-asc">Oldest date</option>
                <option value="amount-desc">Highest amount</option>
                <option value="amount-asc">Lowest amount</option>
              </select>
            </label>
            {hasFilters && (
              <button type="button" className="filters-clear" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>

          {ordered.length === 0 ? (
            <div className="panel-empty">No purchases match those filters. Try another search.</div>
          ) : (
            <>
              {!showAll && !hasFilters && (
                <div className="purchases-latest-label">
                  <Icon name="sparkles" size={13} /> Most recent
                </div>
              )}

              <div
                className={`expense-groups ${visible.length >= LARGE_LIST_THRESHOLD ? 'is-large' : ''}`}
                tabIndex={showAll || hasFilters ? 0 : undefined}
              >
                {groups.map(([label, items]) => (
                  <div className="expense-group" key={label}>
                    <div className="date-divider">
                      <span>
                        {groupedByDate
                          ? formatDate(label, { weekday: 'long', month: 'long', day: 'numeric' })
                          : label}
                      </span>
                    </div>

                    {items.map((expense) => (
                      <div className="expense-row" key={expense.id}>
                        <div className="expense-emoji">
                          {CATEGORY_EMOJI[expense.category] || '✨'}
                        </div>

                        <div className="expense-details">
                          <div className="expense-title-line">
                            <strong>{expense.item_name}</strong>
                            <span className="category-chip">{expense.category}</span>
                          </div>
                          <span className="expense-sub">
                            {formatNumber(expense.quantity)} {expense.unit} × {formatMoney(expense.unit_price)}
                            {expense.note ? ` · ${expense.note}` : ''}
                          </span>
                        </div>

                        <div className="expense-amount">{formatMoney(expense.amount)}</div>

                        <div className="row-actions">
                          <button type="button" className="icon-button" title="Edit" onClick={() => onEdit(expense)}>
                            <Icon name="pencil" size={16} />
                          </button>
                          <button type="button" className="icon-button danger" title="Delete" onClick={() => onDelete(expense)}>
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {!hasFilters && expenses.length > 1 && (
                <button
                  type="button"
                  className="purchases-toggle"
                  aria-expanded={showAll}
                  onClick={() => setShowAll((current) => !current)}
                >
                  <Icon name="chevron" size={15} className={showAll ? 'is-up' : ''} />
                  {showAll
                    ? 'Show only the newest purchase'
                    : `Show ${hiddenCount} earlier ${hiddenCount === 1 ? 'purchase' : 'purchases'}`}
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
