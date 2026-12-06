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

/* ---------------- Content ---------------- */

const ContentCtx = createContext(null);

export function ContentProvider({ children }) {
  const { expire } = useAuth();
  const [state, setState] = useState({ data: null, version: null, updatedAt: null, error: null });
  const versionRef = useRef(null);

  const apply = useCallback((r) => {
    versionRef.current = r.version;
    setState({ data: r.data, version: r.version, updatedAt: r.updatedAt, error: null });
  }, []);

  const handle = useCallback(
    (err) => {
      if (err.status === 401) expire();
      throw err;
    },
    [expire],
  );

  const reload = useCallback(
    () => api.getContent().then(apply).catch((e) => {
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
      reload,
      /** Saves one section; uses the latest known version for optimistic locking. */
      save: (section, data) => api.saveSection(section, data, versionRef.current).then(apply).catch(handle),
      restore: (id) => api.restore(id).then(apply).catch(handle),
      reset: () => api.reset().then(apply).catch(handle),
    }),
    [state, reload, apply, handle],
  );
  return <ContentCtx.Provider value={value}>{children}</ContentCtx.Provider>;
}

export const useContent = () => useContext(ContentCtx);

/* ---------------- Draft editing helper ---------------- */

const clone = (v) => (v == null ? v : structuredClone(v));

/**
 * Local editable copy of one content section with dirty tracking and a
 * browser "leave page?" guard while there are unsaved changes.
 */
export function useDraft(section) {
  const { data, save } = useContent();
  const toast = useToast();
  const source = data?.[section];
  const [draft, setDraft] = useState(() => clone(source));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);
  const sourceJson = JSON.stringify(source);
  const baseRef = useRef(sourceJson);

  // Re-sync only when this section's saved value really changes (save, restore, reload) —
  // not merely because another section was saved and the data object was replaced.
  useEffect(() => {
    if (sourceJson === baseRef.current) return;
    baseRef.current = sourceJson;
    setDraft(clone(source));
    setErrors([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceJson]);

  const dirty = draft !== undefined && JSON.stringify(draft) !== baseRef.current;

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  /** Returns true on success. Pass { quiet: true } to suppress the success toast (multi-section saves). */
  const commit = async ({ quiet = false } = {}) => {
    setSaving(true);
    setErrors([]);
    try {
      await save(section, draft);
      if (!quiet) toast('Saved — the website now shows your changes.');
      return true;
    } catch (e) {
      setErrors(e.details?.length ? e.details : [e.message]);
      toast(e.message, 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    draft,
    setDraft,
    dirty,
    saving,
    errors,
    commit,
    discard: () => {
      setDraft(clone(source));
      setErrors([]);
    },
  };
}
