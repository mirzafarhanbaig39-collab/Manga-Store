import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const scrypt = promisify(scryptCallback);
const hashToken = (value) => createHash('sha256').update(value).digest('hex');
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
export function createAuth({ databasePath = '.data/accounts.sqlite', adminIds = (process.env.MV_ADMIN_IDS || '').split(',').map(id=>id.trim()), publicOrigin = process.env.PUBLIC_ORIGIN } = {}) {
  const schema = `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS spotlight (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS session_expiration ON sessions(expires);`;
  let db, opening;
  async function connect() {
    if (process.env.VERCEL) {
      const { get, put, del } = await import('@vercel/blob');
      const read = async path => {
        const result = await get(path, { access: 'private', useCache: false });
        if (!result) return null;
        return new Response(result.stream).json();
      };
      const write = (path, record) => put(path, JSON.stringify(record), {
        access: 'private', addRandomSuffix: false, allowOverwrite: false,
        contentType: 'application/json'
      });
      const account = email => 'accounts/' + hashToken(email) + '.json';
      const session = key => 'sessions/' + key + '.json';
      return {
        close() {},
        spotlight: () => read('editorial/spotlight.json'),
        publish: data => put('editorial/spotlight.json', JSON.stringify(data), {
          access: 'private', addRandomSuffix:false, allowOverwrite:true, contentType:'application/json'
        }),
        find: email => read(account(email)),
        async register(name, email, salt, password_hash) {
          const id = randomBytes(16).toString('hex');
          try { await write(account(email), { id, name, email, salt, password_hash }); }
          catch (error) {
            if (await read(account(email))) throw Object.assign(error, { code: 'CONSTRAINT' });
            throw error;
          }
          return id;
        },
        save: (key, user, expires) => write(session(key), { user: publicUser(user), expires }),
        remove: key => del(session(key)),
        async restore(key) {
          const row = await read(session(key));
          if (!row) return null;
          if (row.expires > Date.now()) return row.user;
          await del(session(key));
          return null;
        }
      };
    }
    if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
    const local = new DatabaseSync(databasePath);
    local.exec('PRAGMA journal_mode = WAL;' + schema);
    return {
      close: () => local.close(),
      spotlight: () => JSON.parse(local.prepare('SELECT data FROM spotlight WHERE id=1').get()?.data || 'null'),
      publish: data => local.prepare('INSERT OR REPLACE INTO spotlight VALUES (1, ?)').run(JSON.stringify(data)),
      find: email => local.prepare('SELECT * FROM users WHERE email = ?').get(email),
      register: (...args) => Number(local.prepare('INSERT INTO users (name,email,salt,password_hash) VALUES (?,?,?,?)').run(...args).lastInsertRowid),
      remove: key => local.prepare('DELETE FROM sessions WHERE token_hash = ?').run(key),
      save(key, user, expires) {
        local.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
        local.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, user.id, expires);
      },
      restore: key => local.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires > ?').get(key, Date.now())
    };
  }
  const attempts = new Map();
  const isAdmin = row => Boolean(row && adminIds.includes(String(row.id)));
  const publicUser = (row) => row ? { id: row.id, name: row.name, email: row.email, admin: isAdmin(row) } : null;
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
    if (previous) await db.remove(hashToken(previous));
    const token = randomBytes(32).toString('hex');
    await db.save(hashToken(token), user, Date.now() + 7 * 86400000);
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
        const editorial = path === '/api/auth/spotlight';
        if (editorial && !adminIds.some(Boolean)) {
          if(req.method==='GET') json(res,200,{featuredIds:[]});
          else json(res,403,{error:'Administrator access required.'});
          return true;
        }
        if (!db) {
          opening ??= connect().catch(error => { opening = null; throw error; });
          db = await opening;
        }
        if (editorial && req.method === 'GET') {
          const data = await db.spotlight() || {featuredIds:[],notes:{}};
          const user = tokenOf(req) && await db.restore(hashToken(tokenOf(req)));
          json(res,200,isAdmin(user) ? data : {featuredIds:data.featuredIds});
          return true;
        }
        if (req.method === 'GET' && path === '/api/auth/me') {
          const row = await db.restore(hashToken(tokenOf(req)));
          json(res, 200, { user: publicUser(row) }); return true;
        }
        if (req.method !== 'POST') { json(res, 405, { error: 'Method not allowed.' }); return true; }
        const expectedOrigin = publicOrigin || (process.env.VERCEL ? "https://" : "http://") + req.headers.host;
        if (req.headers.origin !== expectedOrigin) { json(res, 403, { error: 'Please submit this form from MangaVerse.' }); return true; }
        if (editorial) {
          const user = tokenOf(req) && await db.restore(hashToken(tokenOf(req)));
          if (!isAdmin(user)) { json(res,403,{error:'Administrator access required.'}); return true; }
          const {featuredIds,notes} = await body(req);
          if (!Array.isArray(featuredIds) || featuredIds.length>12 ||
              !featuredIds.every(id=>Number.isSafeInteger(id)&&id>0)) {
            json(res,400,{error:'Select up to 12 valid AniList IDs.'}); return true;
          }
          const ids = [...new Set(featuredIds)];
          const safeNotes = Object.fromEntries(ids.map(id=>[id,typeof notes?.[id]==='string'?notes[id].slice(0,100):'']));
          await db.publish({featuredIds:ids,notes:safeNotes});
          json(res,200,{published:true}); return true;
        }
        if (path === '/api/auth/logout') {
          await db.remove(hashToken(tokenOf(req)));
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
          if (await db.find(email)) { json(res, 409, { error: 'Unable to create an account with this email. Try signing in.' }); return true; }
          const salt = randomBytes(16).toString('hex');
          const passwordHash = (await scrypt(password, salt, 64, options)).toString('hex');
          try {
            const id = await db.register(name, email, salt, passwordHash);
            await startSession(req, res, { id, name, email }, 201);
          } catch (error) {
            if (error.code?.includes('CONSTRAINT') || /UNIQUE constraint/.test(error.message)) json(res, 409, { error: 'Unable to create an account with this email. Try signing in.' });
            else throw error;
          }
        } else {
          const user = await db.find(email);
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
