import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createAuth } from './auth.mjs';
test('signup, session restoration, logout, wrong-password rejection and login', async () => {
  const auth = createAuth({ databasePath: ':memory:' });
  const server = createServer(async (req, res) => { if (!(await auth.handle(req, res, new URL(req.url, 'http://localhost').pathname))) res.writeHead(404).end(); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, cookie) => fetch(origin + '/api/auth/' + path, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
  try {
    const values = { name: 'Test Reader', email: 'test-reader@example.invalid', password: 'a test password for verification' };
    const signup = await post('register', values);
    assert.equal(signup.status, 201);
    const signedUp = await signup.json();
    assert.equal(signedUp.user.email, values.email);
    assert.equal('password_hash' in signedUp.user, false);
    const setCookie = signup.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/); assert.match(setCookie, /SameSite=Lax/);
    const cookie = setCookie.split(';')[0];
    const restored = await (await fetch(origin + '/api/auth/me', { headers: { Cookie: cookie } })).json();
    assert.equal(restored.user.name, 'Test Reader');
    assert.equal((await post('register', values)).status, 409);
    assert.equal((await post('logout', {}, cookie)).status, 200);
    assert.equal((await (await fetch(origin + '/api/auth/me', { headers: { Cookie: cookie } })).json()).user, null);
    assert.equal((await post('login', { email: values.email, password: 'incorrect password' })).status, 401);
    const login = await post('login', { email: values.email.toUpperCase(), password: values.password });
    assert.equal(login.status, 200);
    assert.notEqual(login.headers.get('set-cookie').split(';')[0], cookie);
    const csrf = await fetch(origin + '/api/auth/login', { method: 'POST', headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
    assert.equal(csrf.status, 403);
    assert.equal((await post('register', { ...values, email: 'weak@example.invalid', password: 'short' })).status, 400);
    for (let i = 0; i < 10; i++) await post('login', { email: values.email, password: 'wrong' });
    assert.equal((await post('login', { email: values.email, password: 'wrong' })).status, 429);
  } finally { server.closeAllConnections(); await new Promise((done) => server.close(done)); auth.close(); }
});
