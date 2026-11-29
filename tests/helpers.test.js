import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
  clear: () => {},
};

test('currency helpers format display values without converting them', async () => {
  const { setCurrency } = await import('../src/currency.js');
  const { currencySymbol, formatMoney, formatNumber } = await import('../src/utils.js');

  setCurrency('USD');
  assert.equal(formatMoney(1234.56), '$1,234.56');
  assert.equal(currencySymbol(), '$');

  setCurrency('JPY');
  const yen = formatMoney(1234.56);
  const symbol = currencySymbol();
  assert.ok(yen.startsWith(symbol), `${yen} should start with ${symbol}`);
  assert.ok(yen.includes('1,235'), `${yen} should round to 1,235`);

  assert.equal(formatNumber(1.2345), '1.235');
  assert.equal(formatNumber(0), '0');
});

test('date helpers create and format ISO week dates', async () => {
  const { addDays, formatDate, hasWeekEnded, isoDate, mondayOf, weekLabel } = await import(
    '../src/utils.js'
  );

  assert.equal(formatDate('2026-01-06', { month: 'short', day: 'numeric' }), 'Jan 6');
  assert.equal(isoDate(new Date(2026, 0, 6)), '2026-01-06');
  assert.equal(isoDate(mondayOf(new Date(2026, 0, 4))), '2025-12-29');
  assert.equal(isoDate(addDays(new Date(2026, 0, 31), 1)), '2026-02-01');
  assert.equal(weekLabel(new Date(2026, 0, 6)), 'Week of Jan 6');

  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  assert.equal(hasWeekEnded({ week_end: isoDate(yesterday) }), true);
  assert.equal(hasWeekEnded({ week_end: isoDate(tomorrow) }), false);
  assert.equal(hasWeekEnded({}), false);
});
