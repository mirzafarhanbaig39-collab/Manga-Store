import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const scrypt = promisify(scryptCallback);
const hashToken = (value) => createHash('sha256').update(value).digest('hex');
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
export function createAuth({ databasePath = '.data/accounts.sqlite', publicOrigin = process.env.PUBLIC_ORIGIN } = {}) {
  const schema = `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS session_expiration ON sessions(expires);`;
  let db, opening;
  async function connect() {
    if (process.env.VERCEL) {
      const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
      if (!url || !authToken) throw Object.assign(new Error('Accounts are not configured yet. You can still read as a guest.'), { status: 503 });
      const { createClient } = await import('@libsql/client/web');
      const client = createClient({ url, authToken });
      await client.executeMultiple(schema);
      return {
        close: () => client.close(),
        prepare: sql => ({
          get: async (...args) => (await client.execute({ sql, args })).rows[0],
          run: (...args) => client.execute({ sql, args })
        })
      };
    }
    if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
    const local = new DatabaseSync(databasePath);
    local.exec('PRAGMA journal_mode = WAL;' + schema);
    return local;
  }
  const attempts = new Map();
  const publicUser = (row) => row ? { id: row.id, name: row.name, email: row.email } : null;
  const tokenOf = (req) => req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith('mv_session='))?.slice(11) || '';
  function json(res, status, body, headers = {}) { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(body)); }
  function cookie(req, token, age) { return `mv_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${publicOrigin?.startsWith('https://') || process.env.VERCEL || req.socket.encrypted ? '; Secure' : ''}`; }
  async function body(req) {
    let value = req.body == null ? '' : typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(value) > 8192) throw Object.assign(new Error('Request is too large.'), { status: 413 });
    if (req.body == null) for await (const chunk of req) { value += chunk; if (Buffer.byteLength(value) > 8192) throw Object.assign(new Error('Request is too large.'), { status: 413 }); }
    try { const parsed = JSON.parse(value); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(); return parsed; }
    catch { throw Object.assign(new Error('Enter valid account details.'), { status: 400 }); }
  }
  async function startSession(req, res, user, status = 200) {
    const previous = tokenOf(req);
    if (previous) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(previous));
    await db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    const token = randomBytes(32).toString('hex');
    await db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hashToken(token), user.id, Date.now() + 7 * 86400000);
    json(res, status, { user: publicUser(user) }, { 'Set-Cookie': cookie(req, token, 7 * 86400) });
  }
  return {
    close: () => db?.close(),
    async handle(req, res, path) {
      if (!path.startsWith('/api/auth/')) return false;
      try {
        if (path === '/api/auth/me' && req.method === 'GET' && !tokenOf(req)) {
          json(res, 200, { user: null }); return true;
        }
        if (!db) {
          opening ??= connect().catch(error => { opening = null; throw error; });
          db = await opening;
        }
        if (req.method === 'GET' && path === '/api/auth/me') {
          const row = await db.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires > ?').get(hashToken(tokenOf(req)), Date.now());
          json(res, 200, { user: publicUser(row) }); return true;
        }
        if (req.method !== 'POST') { json(res, 405, { error: 'Method not allowed.' }); return true; }
        const expectedOrigin = publicOrigin || (process.env.VERCEL ? "https://" : "http://") + req.headers.host;
        if (req.headers.origin !== expectedOrigin) { json(res, 403, { error: 'Please submit this form from MangaVerse.' }); return true; }
        if (path === '/api/auth/logout') {
          await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(tokenOf(req)));
          json(res, 200, { user: null }, { 'Set-Cookie': cookie(req, '', 0) }); return true;
        }
        if (!['/api/auth/register', '/api/auth/login'].includes(path)) { json(res, 404, { error: 'Account route not found.' }); return true; }
        const input = await body(req);
        const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
        const password = typeof input.password === 'string' ? input.password : '';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length > 128) { json(res, 400, { error: 'Enter a valid email and password.' }); return true; }
        const key = `${req.socket.remoteAddress}:${email}`;
        const now = Date.now();
        if (attempts.size > 10000) for (const [k, value] of attempts) if (value.until < now) attempts.delete(k);
        let limit = attempts.get(key);
        if (!limit || limit.until < now) { limit = { count: 0, until: now + 15 * 60000 }; attempts.set(key, limit); }
        // Limit by source as well as account to prevent changing emails to bypass throttling.
        const sourceKey = `ip:${req.socket.remoteAddress}`;
        let source = attempts.get(sourceKey);
        if (!source || source.until < now) { source = { count: 0, until: now + 15 * 60000 }; attempts.set(sourceKey, source); }
        if (++limit.count > 10 || ++source.count > 50) { json(res, 429, { error: 'Too many attempts. Please try again in 15 minutes.' }, { 'Retry-After': '900' }); return true; }
        if (path.endsWith('/register')) {
          const name = typeof input.name === 'string' ? input.name.trim() : '';
          if (name.length < 2 || name.length > 60 || password.length < 12) { json(res, 400, { error: 'Use a name of 2–60 characters and a password of at least 12 characters.' }); return true; }
          if (await db.prepare('SELECT id FROM users WHERE email = ?').get(email)) { json(res, 409, { error: 'Unable to create an account with this email. Try signing in.' }); return true; }
          const salt = randomBytes(16).toString('hex');
          const passwordHash = (await scrypt(password, salt, 64, options)).toString('hex');
          try {
            const result = await db.prepare('INSERT INTO users (name, email, salt, password_hash) VALUES (?, ?, ?, ?)').run(name, email, salt, passwordHash);
            await startSession(req, res, { id: Number(result.lastInsertRowid), name, email }, 201);
          } catch (error) {
            if (error.code?.includes('CONSTRAINT') || /UNIQUE constraint/.test(error.message)) json(res, 409, { error: 'Unable to create an account with this email. Try signing in.' });
            else throw error;
          }
        } else {
          const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
          const supplied = await scrypt(password, user?.salt || '00000000000000000000000000000000', 64, options);
          const correct = user && timingSafeEqual(supplied, Buffer.from(user.password_hash, 'hex'));
          if (!correct) { json(res, 401, { error: 'Email or password is incorrect.' }); return true; }
          attempts.delete(key);
          await startSession(req, res, user);
        }
      } catch (error) { json(res, error.status || 500, { error: error.status ? error.message : 'Account service is unavailable. Please try again.' }); }
      return true;
    },
  };
}
