import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { defaultContent } from './defaultContent.js';

const ContentContext = createContext(null);

const API_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
/** How long to wait for the admin API before falling back to the bundled content. */
const API_WAIT_MS = 2500;

/**
 * Provides site content. When VITE_API_URL is set, the content managed in the
 * admin panel is fetched first (briefly holding the first paint to avoid a flash
 * of old content); if the API is unreachable the bundled defaults are used.
 */
export function ContentProvider({ children }) {
  const [content, setContent] = useState(API_URL ? null : defaultContent);

  useEffect(() => {
    if (!API_URL) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setContent((c) => c ?? defaultContent);
    }, API_WAIT_MS);
    fetch(`${API_URL}/content`, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        if (data && typeof data === 'object' && Array.isArray(data.events)) setContent({ ...defaultContent, ...data });
        else setContent((c) => c ?? defaultContent);
      })
      .catch(() => {
        // A cancelled request (unmount / React StrictMode re-run) is not a failure — don't fall back.
        if (!ctrl.signal.aborted) setContent((c) => c ?? defaultContent);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  const value = useMemo(() => {
    if (!content) return null;
    const areaBySlug = Object.fromEntries(content.areas.map((a) => [a.slug, a]));
    const { site } = content;
    const wa = (text = site.whatsappGreeting) =>
      `https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(text)}`;
    return { ...content, areaBySlug, wa, tel: `tel:${site.phoneHref}` };
  }, [content]);

  // Hold rendering (page background only) until content is known.
  if (!value) return null;
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent() {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useContent must be used inside <ContentProvider>');
  return ctx;
}
