import { createContext, useContext, useEffect, useState } from 'react';
const AuthContext = createContext(null);
async function authRequest(path, data) {
  let response;
  try { response = await fetch(`/api/auth/${path}`, { method: data ? 'POST' : 'GET', credentials: 'same-origin', headers: data ? { 'Content-Type': 'application/json' } : undefined, body: data ? JSON.stringify(data) : undefined }); }
  catch { throw new Error('Cannot reach the account service. Please try again.'); }
  let result;
  try { result = await response.json(); } catch { throw new Error('Account service is unavailable. Please restart the local preview.'); }
  if (!response.ok) throw new Error(result.error || 'Unable to access your account.');
  return result;
}
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; authRequest('me').then((r) => { if (active) setUser(r.user); }).catch(() => {}).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  const authenticate = async (mode, data) => { const result = await authRequest(mode === 'signup' ? 'register' : 'login', data); setUser(result.user); return result.user; };
  const logout = async () => { await authRequest('logout', {}); setUser(null); };
  return <AuthContext.Provider value={{ user, loading, authenticate, logout }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
