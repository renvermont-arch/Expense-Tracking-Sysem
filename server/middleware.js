import { timingSafeEqual } from 'node:crypto';

export function rateLimit({ windowMs = 60_000, max = 300, now = () => Date.now() } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const current = now();
    let record = hits.get(key);

    if (!record || current - record.start >= windowMs) {
      record = { start: current, count: 0 };
      hits.set(key, record);
    }
    record.count += 1;

    if (record.count > max) {
      const retryAfter = Math.max(1, Math.ceil((record.start + windowMs - current) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many requests. Please try again in a moment.' });
    }
    return next();
  };
}

export function apiAuth({ token } = {}) {
  if (!token) return (_req, _res, next) => next();

  const expected = Buffer.from(token);

  return (req, res, next) => {
    if (req.path === '/health') return next();

    const header = req.get?.('authorization') || req.headers?.authorization || '';
    const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
    const actual = Buffer.from(provided);
    const valid = actual.length === expected.length && timingSafeEqual(actual, expected);

    if (!valid) {
      return res.status(401).json({ error: 'This app is not authorised to use this API.' });
    }
    return next();
  };
}
