import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { defaultContent } from './defaultContent.js';
import { pad2, withProfileUrls } from '../lib/utils.js';

const ContentContext = createContext(null);

const API_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
/** How long to wait for the admin API before showing only what is bundled in the code (it still swaps in when it arrives). */
const API_WAIT_MS = 5000; // a cold-started serverless API (Vercel) can take a few seconds

/**
 * Text comes from defaultContent.js, except the profiles, which the admin panel manages. The admin API returns:
 *   photos   — { "<slot key>": "<url>" } replacement page photos, swapped in here (keys: adminPanel/server/slots.js)
 *   profiles — every profile, in order (empty/missing = the profiles in defaultContent.js)
 *   focus    — { heading, slugs } the home page's "Profiles in focus": its heading and the ids of up to 6 profiles
 */
export function withAdminContent(base, { photos, focus, profiles } = {}) {
  if (!photos || typeof photos !== 'object') photos = {};
  const pick = (key, original) => (typeof photos[key] === 'string' && photos[key] ? photos[key] : original);
  // The code's profiles are only a fallback for when the admin API can't be reached (profiles missing).
  const all = Array.isArray(profiles)
    ? profiles
    : base.events.map((e) => ({ ...e, image: pick(`events.${e.slug}`, e.image) }));
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  const chosen = (Array.isArray(focus?.slugs) ? focus.slugs : []).map((s) => bySlug.get(s)).filter(Boolean).slice(0, 6);
  const chosenSlugs = new Set(chosen.map((p) => p.slug));
  // Every profile, each with a URL built from its name: the home page's chosen profiles first (01—06), then the rest.
  const events = withProfileUrls([...chosen, ...all.filter((p) => !chosenSlugs.has(p.slug))]);
  const focusProfiles = events.slice(0, chosen.length);
  const moreProfiles = events.slice(chosen.length);
  // The small heading's count follows the number of profiles shown: "THE EDIT · 01—06".
  const count = `01—${pad2(focusProfiles.length)}`;
  const prefix = String(focus?.heading?.eyebrow ?? '').trim();
  return {
    ...base,
    home: {
      ...base.home,
      hero: { ...base.home.hero, image: pick('home.hero', base.home.hero.image) },
      experience: { ...base.home.experience, image: pick('home.experience', base.home.experience.image) },
    },
    pages: { ...base.pages, about: { ...base.pages.about, image: pick('pages.about', base.pages.about.image) } },
    focus:
      focusProfiles.length && focus.heading
        ? { heading: { ...focus.heading, eyebrow: prefix ? `${prefix} · ${count}` : count }, profiles: focusProfiles }
        : null,
    // Every profile, for the Profiles page, profile pages and location pages.
    events,
    // The profiles not in focus, for "A wider point of view".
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
