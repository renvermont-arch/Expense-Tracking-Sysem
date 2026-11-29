import assert from 'node:assert/strict';
import test from 'node:test';
import { computeSummary } from '../src/offline.js';

test('computeSummary totals, groups, and ranks expenses', () => {
  const summary = computeSummary([
    { item_name: 'Lunch', category: 'Food', amount: 10, purchased_at: '2026-01-05' },
    { item_name: 'Coffee', category: 'Drinks', amount: 2.5, purchased_at: '2026-01-05' },
    { item_name: 'Bus', category: 'Transport', amount: 1.25, purchased_at: '2026-01-06' },
  ]);

  assert.equal(summary.total, 13.75);
  assert.equal(summary.item_count, 3);
  assert.equal(summary.average, 4.58);
  assert.equal(summary.largest, 10);
  assert.deepEqual(summary.top_item, { item_name: 'Lunch', amount: 10 });

  assert.deepEqual(summary.categories, [
    { category: 'Food', total: 10, count: 1 },
    { category: 'Drinks', total: 2.5, count: 1 },
    { category: 'Transport', total: 1.25, count: 1 },
  ]);

  assert.deepEqual(summary.daily, [
    { date: '2026-01-05', total: 12.5, count: 2 },
    { date: '2026-01-06', total: 1.25, count: 1 },
  ]);
});

test('computeSummary ignores invalid amounts', () => {
  const summary = computeSummary([
    { item_name: 'Broken', category: 'Other', amount: 'not a number', purchased_at: '2026-01-05' },
    { item_name: 'Snack', category: 'Food', amount: 3, purchased_at: '2026-01-05' },
  ]);

  assert.equal(summary.total, 3);
  assert.equal(summary.average, 1.5);
  assert.equal(summary.top_item.item_name, 'Snack');
});

test('computeSummary returns safe empty values', () => {
  assert.deepEqual(computeSummary([]), {
    total: 0,
    item_count: 0,
    average: 0,
    largest: 0,
    categories: [],
    daily: [],
    top_item: null,
  });
});
