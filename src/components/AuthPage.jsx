import {Shelf} from './Library'
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
export function AuthPage({ signup = false }) {
  const { user, loading, authenticate, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (signup && values.password !== values.confirm) { setError('Your passwords do not match.'); return; }
    setBusy(true);
    try { await authenticate(signup ? 'signup' : 'login', { name: values.name, email: values.email, password: values.password }); navigate('/account', { replace: true }); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <main className="login-page wrap"><section className="login-card" aria-labelledby="account-title">
    <p className="eyebrow">YOUR MANGAVERSE</p>
    {loading ? <p role="status">Checking your session...</p> : user ? <>
      <h1 id="account-title">Hello, <em>{user.name}.</em></h1><p className="login-intro">You’re signed in as {user.email}.</p><p>Your account is ready. Chapter availability depends on the provider. Favorites currently stay on this device.</p>
      <div className="hero-actions"><Link className="button button-red" to="/manga">Explore manga</Link><Link className="button button-outline" to="/favorites">Your favorites</Link></div>
      {user.admin&&<Link className="button button-outline" to="/admin">Admin dashboard</Link>}<Shelf full/><button className="button button-outline" disabled={busy} onClick={async () => { setBusy(true); try { await logout(); navigate('/login'); } catch (e) { setError(e.message); } finally { setBusy(false); } }}>Sign out</button>
    </> : <>
      <h1 id="account-title">{signup ? <>Start your <em>next story.</em></> : <>Welcome <em>back.</em></>}</h1>
      <p className="login-intro">{signup ? 'Create your free reader account.' : 'Sign in to your reader account.'}</p>
      <form className="login-form" onSubmit={submit}>
        {signup && <><label htmlFor="account-name">Display name</label><input id="account-name" name="name" minLength={2} maxLength={60} autoComplete="nickname" required /></>}
        <label htmlFor="account-email">Email address</label><input id="account-email" name="email" type="email" autoComplete="email" maxLength={254} required />
        <label htmlFor="account-password">Password</label><input id="account-password" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 12 : 1} maxLength={128} required />
        {signup && <><small>Use at least 12 characters. A few unrelated words work well.</small><label htmlFor="account-confirm">Confirm password</label><input id="account-confirm" name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></>}
        <button className="button button-red" type="submit" disabled={busy}>{busy ? 'Please wait...' : signup ? 'Create account' : 'Sign in'}</button>
      </form>
      <p>{signup ? 'Already have an account? ' : 'New to MangaVerse? '}<Link className="text-link" to={signup ? '/login' : '/signup'}>{signup ? 'Sign in' : 'Create an account'}</Link></p>
      <p className="account-note">Reading does not require an account. Account recovery and email verification are not available yet.</p>
    </>}
    {error && <p className="login-status catalog-error" role="alert">{error}</p>}
    <Link className="text-link" to="/manga">Browse manga</Link>
  </section></main>;
}
