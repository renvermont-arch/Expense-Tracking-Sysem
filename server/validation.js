const LIMITS = {
  quantity: 1_000_000,
  unitPrice: 1_000_000_000,
  amount: 1_000_000_000_000,
};

export const clean = (value, max = 255) => String(value ?? '').trim().slice(0, max);

export const round2 = (value) => Math.round(Number(value) * 100) / 100;

export const normalizeScope = (value) => (value === 'personal' ? 'personal' : 'general');

export function isDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateSession(body = {}) {
  const name = clean(body.name, 120);
  const note = clean(body.note, 255);
  const scope = normalizeScope(body.scope);
  const { week_start, week_end } = body;

  const errors = [];
  if (!name) errors.push('Please give this week a name.');
  if (!isDate(week_start) || !isDate(week_end)) {
    errors.push('Please choose valid start and end dates.');
  } else if (week_end < week_start) {
    errors.push('The end date must be on or after the start date.');
  }

  return {
    errors,
    values: { name, note, scope, week_start, week_end },
  };
}

export function validateSessionUpdate(body = {}) {
  const fields = {};
  const errors = [];

  if (body.name !== undefined) {
    const name = clean(body.name, 120);
    if (!name) errors.push('Please give this week a name.');
    fields.name = name;
  }
  if (body.note !== undefined) fields.note = clean(body.note, 255);
  if (!Object.keys(fields).length) errors.push('Nothing to update.');

  return { errors, fields };
}

export function validateExpense(body = {}) {
  const item_name = clean(body.item_name, 150);
  const category = clean(body.category, 60) || 'Other';
  const unit = clean(body.unit, 30) || 'pcs';
  const note = clean(body.note, 255);
  const { quantity, unit_price, purchased_at } = body;

  const errors = [];
  const qty = Number(quantity);
  const price = Number(unit_price);
  if (!item_name) errors.push('Please enter what you bought.');
  if (quantity === '' || quantity == null || !Number.isFinite(qty) || qty <= 0) {
    errors.push('Quantity must be greater than zero.');
  } else if (qty > LIMITS.quantity) {
    errors.push('Quantity is too large.');
  }
  if (unit_price === '' || unit_price == null || !Number.isFinite(price) || price < 0) {
    errors.push('Price cannot be negative.');
  } else if (price > LIMITS.unitPrice) {
    errors.push('Price is too large.');
  }
  if (!isDate(purchased_at)) errors.push('Please choose a valid purchase date.');

  const amount = round2((Number(quantity) || 0) * (Number(unit_price) || 0));
  if (amount > LIMITS.amount) errors.push('This expense amount is too large.');

  return {
    errors,
    values: {
      item_name,
      category,
      unit,
      note,
      quantity: Number(quantity),
      unit_price: Number(unit_price),
      amount,
      purchased_at,
    },
  };
}
