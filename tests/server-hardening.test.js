import assert from 'node:assert/strict';
import test from 'node:test';
import { apiAuth, rateLimit } from '../server/middleware.js';
import {
  isDate,
  validateExpense,
  validateSession,
  validateSessionUpdate,
} from '../server/validation.js';

test('date validation rejects impossible calendar dates', () => {
  assert.equal(isDate('2026-01-06'), true);
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('01/06/2026'), false);
  assert.equal(isDate(undefined), false);
});

test('session validation normalizes scope and returns readable errors', () => {
  const valid = validateSession({
    name: '  Week 1  ',
    note: '  notes  ',
    scope: 'personal',
    week_start: '2026-01-05',
    week_end: '2026-01-11',
  });
  assert.deepEqual(valid.errors, []);
  assert.deepEqual(valid.values, {
    name: 'Week 1',
    note: 'notes',
    scope: 'personal',
    week_start: '2026-01-05',
    week_end: '2026-01-11',
  });

  const invalid = validateSession({ name: '', week_start: '2026-01-11', week_end: '2026-01-05' });
  assert.equal(invalid.errors.length, 2);
  assert.match(invalid.errors[0], /give this week a name/i);
  assert.match(invalid.errors[1], /on or after/i);
});

test('session updates require at least one editable field', () => {
  assert.match(validateSessionUpdate({ scope: 'personal' }).errors[0], /nothing to update/i);

  const updated = validateSessionUpdate({ name: ' New name ', note: '  hi  ' });
  assert.deepEqual(updated.errors, []);
  assert.deepEqual(updated.fields, { name: 'New name', note: 'hi' });
});

test('expense validation calculates the amount and rejects bad values', () => {
  const valid = validateExpense({
    item_name: ' Rice ',
    category: '',
    quantity: '1.5',
    unit_price: '3.34',
    purchased_at: '2026-01-06',
  });
  assert.deepEqual(valid.errors, []);
  assert.equal(valid.values.item_name, 'Rice');
  assert.equal(valid.values.category, 'Other');
  assert.equal(valid.values.amount, 5.01);

  assert.match(validateExpense({ item_name: '', quantity: 1, unit_price: 1, purchased_at: '2026-01-06' }).errors[0], /what you bought/i);
  assert.match(validateExpense({ item_name: 'Tea', quantity: 0, unit_price: 1, purchased_at: '2026-01-06' }).errors[0], /quantity/i);
  assert.match(validateExpense({ item_name: 'Tea', quantity: 1, unit_price: -2, purchased_at: '2026-01-06' }).errors[0], /price/i);
  assert.match(validateExpense({ item_name: 'Tea', quantity: 1, unit_price: 2, purchased_at: 'bad' }).errors[0], /valid purchase date/i);
});

test('rate limiting allows a window, then asks clients to retry', () => {
  let now = 0;
  const headers = {};
  const res = {
    set(name, value) {
      headers[name] = value;
      return this;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalls = 0;
  const next = () => {
    nextCalls += 1;
  };
  const limit = rateLimit({ windowMs: 1000, max: 2, now: () => now });
  const req = { ip: '127.0.0.1' };

  limit(req, res, next);
  limit(req, res, next);
  assert.equal(nextCalls, 2);

  limit(req, res, next);
  assert.equal(nextCalls, 2);
  assert.equal(res.code, 429);
  assert.equal(headers['Retry-After'], '1');
  assert.match(res.body.error, /too many requests/i);

  now = 1000;
  limit(req, res, next);
  assert.equal(nextCalls, 3);
});

test('API auth allows health checks and checks bearer tokens safely', () => {
  const open = apiAuth({});
  const guarded = apiAuth({ token: 'secret-token' });
  const calls = [];
  const next = () => calls.push('next');

  open({ path: '/anything' }, {}, next);

  guarded({ path: '/health' }, {}, next);
  guarded({ path: '/sessions', get: () => 'Bearer secret-token' }, {}, next);
  assert.deepEqual(calls, ['next', 'next', 'next']);

  let code;
  let body;
  const res = {
    status(value) {
      code = value;
      return this;
    },
    json(value) {
      body = value;
      return this;
    },
  };
  guarded({ path: '/sessions', get: () => 'Bearer wrong-token' }, res, next);
  assert.equal(code, 401);
  assert.match(body.error, /not authorised/i);
  assert.equal(calls.length, 3);
});
