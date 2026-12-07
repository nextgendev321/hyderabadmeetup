import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';

/* ---------------- Auth ---------------- */

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = checking, null = signed out

  useEffect(() => {
    api.me().then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);

  const value = useMemo(
    () => ({
      user,
      login: async (u, p) => setUser((await api.login(u, p)).user),
      logout: async () => {
        await api.logout().catch(() => {});
        setUser(null);
      },
      expire: () => setUser(null),
    }),
    [user],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

/* ---------------- Toasts ---------------- */

const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, tone = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 7000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>{t.message}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ---------------- Photos ---------------- */

const ContentCtx = createContext(null);

/**
 * What the admin manages — page photos, every profile, and "Profiles in focus" ({ heading, slugs }: which profiles the
 * home page shows) — plus photo sections and locations read from the landing page code.
 */
export function ContentProvider({ children }) {
  const { expire } = useAuth();
  const [state, setState] = useState({ photos: null, focus: null, profiles: [], sections: null, siteInfo: null, version: null, updatedAt: null, error: null });
  const versionRef = useRef(null);

  const apply = useCallback((r) => {
    versionRef.current = r.version;
    setState((s) => ({ ...s, photos: r.data.photos ?? {}, focus: r.data.focus ?? null, profiles: r.data.profiles ?? [], version: r.version, updatedAt: r.updatedAt, error: null }));
  }, []);

  const handle = useCallback(
    (err) => {
      if (err.status === 401) expire();
      throw err;
    },
    [expire],
  );

  const reload = useCallback(
    () =>
      Promise.all([api.getContent(), api.sections(), api.siteInfo()])
        .then(([content, sections, siteInfo]) => {
          apply(content);
          setState((s) => ({ ...s, sections, siteInfo }));
        })
        .catch((e) => {
          if (e.status === 401) expire();
          setState((s) => ({ ...s, error: e.message }));
        }),
    [apply, expire],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  const value = useMemo(
    () => ({
      ...state,
      ready: Boolean(state.photos && state.sections && state.siteInfo),
      reload,
      save: (photos) => api.savePhotos(photos, versionRef.current).then(apply).catch(handle),
      saveProfiles: (profiles, focus) => api.saveProfiles(profiles, focus, versionRef.current).then(apply).catch(handle),
      restore: (id) => api.restore(id).then(apply).catch(handle),
      reset: () => api.reset().then(apply).catch(handle),
    }),
    [state, reload, apply, handle],
  );
  return <ContentCtx.Provider value={value}>{children}</ContentCtx.Provider>;
}

export const useContent = () => useContext(ContentCtx);
