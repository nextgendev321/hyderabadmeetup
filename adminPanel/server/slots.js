import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './config.js';
import { defaultContent as snapshot } from './siteContent.js';

/** Site text lives in the landing page's code; the admin panel manages the profiles and swaps page photos. */
const SOURCE = path.resolve(ROOT, '..', 'landingPage', 'src', 'content', 'defaultContent.js');

/**
 * Loads the landing page content, re-reading it whenever the file changes. Where the landing page
 * isn't deployed alongside (Vercel), the snapshot made by scripts/syncContent.js is used.
 */
export async function loadDefaultContent() {
  if (!fs.existsSync(SOURCE)) return snapshot;
  const { mtimeMs } = fs.statSync(SOURCE);
  const { defaultContent } = await import(`${pathToFileURL(SOURCE).href}?v=${mtimeMs}`);
  return defaultContent;
}

/**
 * Every page photo the admin panel can replace, grouped by the section of the site it appears in,
 * in page order. The key is what the database stores and what the landing page looks up
 * (see landingPage/src/content/ContentContext.jsx).
 * Profile photos are part of each profile and are edited on the admin panel's Profiles page.
 */
export async function loadSections() {
  const c = await loadDefaultContent();
  const page = (key, label, original, aspect, path) => ({ key, label, original, aspect, path });

  return [
    {
      id: 'hero',
      page: 'Home page',
      title: 'Hero',
      note: 'The large photo at the very top of the home page — the first thing visitors see.',
      path: '/',
      slots: [page('home.hero', 'Hero photo', c.home.hero.image, '0.95', '/')],
    },
    {
      id: 'in-focus',
      page: 'Home page',
      title: 'Profiles in focus',
      note: 'The profiles chosen for the home page. Profiles and their photos are edited on the Profiles page.',
      path: '/',
      managed: '/profiles', // edited on the admin panel's Profiles page, not here
      slots: [],
    },
    {
      id: 'experience',
      page: 'Home page',
      title: `${clean(c.home.experience.titleLine1)} ${clean(c.home.experience.titleEm)}`.trim(),
      note: 'The large photo beside the text, halfway down the home page.',
      path: '/',
      slots: [page('home.experience', 'Section photo', c.home.experience.image, '1.1', '/')],
    },
    {
      id: 'about',
      page: 'About page',
      title: 'About photo',
      note: 'The photo beside the introduction on the About page.',
      path: '/about',
      slots: [page('pages.about', 'About photo', c.pages.about.image, '1.05', '/about')],
    },
  ];
}

const clean = (t) => String(t ?? '').replace(/[,.]$/, '');

/** Every photo key ever used, with its photo in the code — page photos plus the code's profiles (for old documents). */
export async function loadSlots() {
  const c = await loadDefaultContent();
  const pageSlots = (await loadSections()).flatMap((s) => s.slots);
  return [...pageSlots, ...c.events.map((e) => ({ key: `events.${e.slug}`, original: e.image }))];
}

/** Pulls the photo values out of the old full-content documents (before text moved into code). */
export function photosFromLegacy(data, slots) {
  if (!data || typeof data !== 'object') return {};
  if (data.photos && typeof data.photos === 'object') return data.photos;
  const found = {
    'home.hero': data.home?.hero?.image,
    'home.experience': data.home?.experience?.image,
    'pages.about': data.pages?.about?.image,
  };
  for (const e of Array.isArray(data.events) ? data.events : []) if (e?.slug) found[`events.${e.slug}`] = e.image;
  const original = Object.fromEntries(slots.map((s) => [s.key, s.original]));
  // Keep only real replacements of photos that still exist on the site.
  return Object.fromEntries(
    Object.entries(found).filter(([k, v]) => typeof v === 'string' && v && k in original && v !== original[k]),
  );
}
