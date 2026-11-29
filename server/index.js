import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { getPool, initDb } from './db.js';
import { apiAuth, rateLimit } from './middleware.js';
import {
  clean,
  normalizeScope,
  validateExpense,
  validateSession,
  validateSessionUpdate,
} from './validation.js';

const app = express();

app.disable('x-powered-by');

// For a hosted API, set ALLOWED_ORIGINS to your GitHub Pages URL(s).
// Local development keeps the permissive default for the Vite proxy.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors(allowedOrigins.length ? { origin: allowedOrigins } : undefined));
app.use(express.json({ limit: '32kb' }));

const positiveInt = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
};

app.use('/api', (_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  next();
});
app.use(
  '/api',
  rateLimit({
    windowMs: positiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
    max: positiveInt(process.env.RATE_LIMIT_MAX, 300),
  }),
);
app.use('/api', apiAuth({ token: process.env.API_TOKEN }));

async function sessionExists(id, scope) {
  const params = [id];
  let sql = 'SELECT id FROM sessions WHERE id = ?';
  if (scope) {
    sql += ' AND scope = ?';
    params.push(normalizeScope(scope));
  }
  const [rows] = await getPool().query(sql, params);
  return rows.length > 0;
}

async function expenseInScope(id, scope) {
  const [rows] = await getPool().query(
    `SELECT e.id FROM expenses e
      JOIN sessions s ON s.id = e.session_id
      WHERE e.id = ? AND s.scope = ?`,
    [id, normalizeScope(scope)],
  );
  return rows.length > 0;
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));

/* ------------------------------- sessions ------------------------------- */

app.get('/api/sessions', async (req, res) => {
  const scope = normalizeScope(req.query.scope);
  const [rows] = await getPool().query(
    `SELECT s.id, s.name, s.scope, s.week_start, s.week_end, s.note, s.created_at,
            COUNT(e.id) AS expense_count,
            COALESCE(SUM(e.amount), 0) AS total
     FROM sessions s
     LEFT JOIN expenses e ON e.session_id = s.id
     WHERE s.scope = ?
     GROUP BY s.id
     ORDER BY s.week_start DESC, s.id DESC`,
    [scope],
  );
  res.json(rows);
});

app.post('/api/sessions', async (req, res) => {
  const { errors, values } = validateSession(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const [result] = await getPool().query(
    'INSERT INTO sessions (name, scope, week_start, week_end, note) VALUES (?, ?, ?, ?, ?)',
    [values.name, values.scope, values.week_start, values.week_end, values.note],
  );
  res.status(201).json({
    id: result.insertId,
    name: values.name,
    scope: values.scope,
    week_start: values.week_start,
    week_end: values.week_end,
    note: values.note,
  });
});

app.put('/api/sessions/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid week.' });
  if (!(await sessionExists(id, req.query.scope))) {
    return res.status(404).json({ error: 'Week not found.' });
  }

  const { errors, fields } = validateSessionUpdate(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const values = Object.values(fields);
  values.push(id);
  const [result] = await getPool().query(
    `UPDATE sessions SET ${Object.keys(fields).map((field) => `${field} = ?`).join(', ')} WHERE id = ?`,
    values,
  );
  if (!result.affectedRows) return res.status(404).json({ error: 'Week not found.' });

  const [rows] = await getPool().query(
    'SELECT id, name, scope, week_start, week_end, note FROM sessions WHERE id = ?',
    [id],
  );
  res.json(rows[0]);
});

app.delete('/api/sessions/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid week.' });
  if (!(await sessionExists(id, req.query.scope))) {
    return res.status(404).json({ error: 'Week not found.' });
  }
  const [result] = await getPool().query('DELETE FROM sessions WHERE id = ?', [id]);
  if (!result.affectedRows) return res.status(404).json({ error: 'Week not found.' });
  res.json({ ok: true });
});

/* ------------------------------- expenses ------------------------------- */

app.get('/api/sessions/:id/expenses', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid week.' });
  if (!(await sessionExists(id, req.query.scope))) {
    return res.status(404).json({ error: 'Week not found.' });
  }
  const [rows] = await getPool().query(
    'SELECT * FROM expenses WHERE session_id = ? ORDER BY purchased_at DESC, id DESC',
    [id],
  );
  res.json(rows);
});

app.get('/api/sessions/:id/summary', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid week.' });
  if (!(await sessionExists(id, req.query.scope))) {
    return res.status(404).json({ error: 'Week not found.' });
  }

  const [totals] = await getPool().query(
    `SELECT COALESCE(SUM(amount), 0) AS total,
            COUNT(*) AS item_count,
            COALESCE(AVG(amount), 0) AS average,
            COALESCE(MAX(amount), 0) AS largest
     FROM expenses WHERE session_id = ?`,
    [id],
  );
  const [categories] = await getPool().query(
    `SELECT category, SUM(amount) AS total, COUNT(*) AS count
     FROM expenses WHERE session_id = ? GROUP BY category ORDER BY total DESC`,
    [id],
  );
  const [daily] = await getPool().query(
    `SELECT purchased_at AS date, SUM(amount) AS total, COUNT(*) AS count
     FROM expenses WHERE session_id = ? GROUP BY purchased_at ORDER BY purchased_at ASC`,
    [id],
  );
  const [top] = await getPool().query(
    'SELECT item_name, amount FROM expenses WHERE session_id = ? ORDER BY amount DESC LIMIT 1',
    [id],
  );

  res.json({
    ...totals[0],
    categories,
    daily,
    top_item: top[0] || null,
  });
});

app.post('/api/expenses', async (req, res) => {
  const body = req.body || {};
  const session_id = Number(body.session_id);
  if (!Number.isInteger(session_id) || !(await sessionExists(session_id, body.scope))) {
    return res.status(400).json({ error: 'Please choose a valid week first.' });
  }

  const { errors, values } = validateExpense(body);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const [result] = await getPool().query(
    `INSERT INTO expenses
      (session_id, item_name, category, quantity, unit, unit_price, amount, purchased_at, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [session_id, values.item_name, values.category, values.quantity, values.unit,
      values.unit_price, values.amount, values.purchased_at, values.note],
  );
  res.status(201).json({ id: result.insertId, session_id, ...values });
});

app.put('/api/expenses/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid expense.' });

  const body = req.body || {};
  if (!(await expenseInScope(id, body.scope || req.query.scope))) {
    return res.status(404).json({ error: 'Expense not found.' });
  }

  const { errors, values } = validateExpense(body);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const [result] = await getPool().query(
    `UPDATE expenses SET item_name = ?, category = ?, quantity = ?, unit = ?,
       unit_price = ?, amount = ?, purchased_at = ?, note = ? WHERE id = ?`,
    [values.item_name, values.category, values.quantity, values.unit, values.unit_price,
      values.amount, values.purchased_at, values.note, id],
  );
  if (!result.affectedRows) return res.status(404).json({ error: 'Expense not found.' });
  res.json({ id, ...values });
});

app.delete('/api/expenses/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid expense.' });
  if (!(await expenseInScope(id, req.query.scope))) {
    return res.status(404).json({ error: 'Expense not found.' });
  }
  const [result] = await getPool().query('DELETE FROM expenses WHERE id = ?', [id]);
  if (!result.affectedRows) return res.status(404).json({ error: 'Expense not found.' });
  res.json({ ok: true });
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));

/* Serve the built React app if it exists (npm run build && npm start). */
const dist = path.resolve(import.meta.dirname, '../dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(dist, 'index.html'));
    }
    next();
  });
}

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request body is not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'That request is too large. Please try a smaller entry.' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

const port = Number(process.env.PORT || 3001);
initDb()
  .then(() => {
    app.listen(port, () => console.log(`API ready at http://localhost:${port}`));
  })
  .catch((err) => {
    console.error('Could not connect to XAMPP MySQL:', err.message);
    console.error('Make sure MySQL is started in XAMPP and check your .env settings.');
    process.exit(1);
  });
