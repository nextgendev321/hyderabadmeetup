import { useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { SITE_URL } from './api.js';
import { ContentProvider, useAuth, useContent } from './state.jsx';
import { Button, PasswordBox } from './components/kit.jsx';
import ChangePassword from './components/ChangePassword.jsx';
import PhotosPage from './pages/Photos.jsx';
import ProfilesPage from './pages/Profiles.jsx';
import HistoryPage from './pages/History.jsx';

function Login() {
  const { login } = useAuth();
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(u, p);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="login">
      <form className="login-card" onSubmit={submit}>
        <span className="brand-mark">HM</span>
        <span className="eyebrow">HYDERABAD MEET · ADMIN</span>
        <h1>Sign in</h1>
        <label>
          Username
          <input autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} autoFocus required />
        </label>
        <label>
          Password
          <PasswordBox autoComplete="current-password" value={p} onChange={setP} required />
        </label>
        {error ? <p className="field-error" role="alert">{error}</p> : null}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

const NAV = [
  { to: '/profiles', label: 'Profiles' },
  { to: '/photos', label: 'Photos' },
  { to: '/history', label: 'History' },
];

function Shell() {
  const { user, logout } = useAuth();
  const { ready, error, reload } = useContent();
  const [menuOpen, setMenuOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  return (
    <div className="shell">
      <aside className={`sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="side-brand">
          <span className="brand-mark">HM</span>
          <span>
            HYDERABAD <i>MEET</i>
            <small>ADMIN PANEL</small>
          </span>
          <button className="icon-btn menu-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu" aria-expanded={menuOpen}>☰</button>
        </div>
        <nav onClick={() => setMenuOpen(false)}>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to}>{n.label}</NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <a href={SITE_URL} target="_blank" rel="noreferrer">Open website ↗</a>
          <span>Signed in as {user}</span>
          <Button onClick={() => setChangingPassword(true)}>Change password</Button>
          <Button onClick={logout}>Sign out</Button>
        </div>
      </aside>
      {changingPassword ? <ChangePassword onClose={() => setChangingPassword(false)} /> : null}
      <main className="content">
        {error && !ready ? (
          <div className="error-list" role="alert">
            <b>Could not load content.</b> {error} <Button onClick={reload}>Try again</Button>
          </div>
        ) : !ready ? (
          <p className="muted">Loading…</p>
        ) : (
          <Routes>
            <Route path="/focus" element={<Navigate to="/profiles" replace />} />
            <Route path="/profiles" element={<ProfilesPage />} />
            <Route path="/photos" element={<PhotosPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="*" element={<Navigate to="/profiles" replace />} />
          </Routes>
        )}
      </main>
    </div>
  );
}

export default function App() {
  const { user } = useAuth();
  if (user === undefined) return <p className="muted center">Loading…</p>;
  if (!user) return <Login />;
  return (
    <ContentProvider>
      <Shell />
    </ContentProvider>
  );
}
