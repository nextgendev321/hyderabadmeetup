import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { defaultContent } from './defaultContent.js';
import { withProfileUrls } from '../lib/utils.js';

const ContentContext = createContext(null);

const API_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
/** How long to wait for the admin API before showing only what is bundled in the code. */
const API_WAIT_MS = 2500;

/**
 * Text comes from defaultContent.js, except the home page's "Profiles in focus" section.
 * The admin API returns:
 *   photos — { "<slot key>": "<url>" } replacement photos, swapped in here (keys: adminPanel/server/slots.js)
 *   focus  — { heading, profiles } the whole "Profiles in focus" section (null/missing = section hidden)
 */
function withAdminContent(base, { photos, focus } = {}) {
  if (!photos || typeof photos !== 'object') photos = {};
  const pick = (key, original) => (typeof photos[key] === 'string' && photos[key] ? photos[key] : original);
  const focusCount = Array.isArray(focus?.profiles) ? focus.profiles.length : 0;
  // Every profile, admin's "Profiles in focus" first, each with a URL built from its name.
  const events = withProfileUrls([
    ...(focusCount ? focus.profiles : []),
    ...base.events.map((e) => ({ ...e, image: pick(`events.${e.slug}`, e.image) })),
  ]);
  const focusProfiles = events.slice(0, focusCount);
  const moreProfiles = events.slice(focusCount);
  return {
    ...base,
    home: {
      ...base.home,
      hero: { ...base.home.hero, image: pick('home.hero', base.home.hero.image) },
      experience: { ...base.home.experience, image: pick('home.experience', base.home.experience.image) },
    },
    pages: { ...base.pages, about: { ...base.pages.about, image: pick('pages.about', base.pages.about.image) } },
    focus: focusProfiles.length && focus.heading ? { heading: focus.heading, profiles: focusProfiles } : null,
    // Every profile, for the Profiles page, profile pages and location pages.
    events,
    // Profiles from the code, for "A wider point of view".
    moreProfiles,
  };
}

export function ContentProvider({ children }) {
  const [content, setContent] = useState(API_URL ? null : withAdminContent(defaultContent));

  useEffect(() => {
    if (!API_URL) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => setContent((c) => c ?? withAdminContent(defaultContent)), API_WAIT_MS);
    fetch(`${API_URL}/content`, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => setContent(withAdminContent(defaultContent, data ?? {})))
      .catch(() => {
        // A cancelled request (unmount / React StrictMode re-run) is not a failure — don't fall back.
        if (!ctrl.signal.aborted) setContent((c) => c ?? withAdminContent(defaultContent));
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

  // Hold rendering (page background only) until photos are known, to avoid swapping images on screen.
  if (!value) return null;
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent() {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useContent must be used inside <ContentProvider>');
  return ctx;
}
