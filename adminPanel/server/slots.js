import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './config.js';

/** All site text lives in the landing page's code; the admin panel only swaps photos. */
const SOURCE = path.resolve(ROOT, '..', 'landingPage', 'src', 'content', 'defaultContent.js');

/** Same as slugify in landingPage/src/lib/utils.js: profile URLs are built from the profile name. */
const slugify = (s) =>
  String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

/** Loads the landing page content, re-reading it whenever the file changes. */
export async function loadDefaultContent() {
  const { mtimeMs } = fs.statSync(SOURCE);
  const { defaultContent } = await import(`${pathToFileURL(SOURCE).href}?v=${mtimeMs}`);
  return defaultContent;
}

/**
 * Every photo the admin panel can replace, grouped by the section of the site it appears in,
 * in page order. The key is what the database stores and what the landing page looks up
 * (see landingPage/src/content/ContentContext.jsx). Profile ranges mirror landingPage/src/pages/Home.jsx.
 * Profiles in focus have their photo inside the section's data, so they are not photo slots.
 */
export async function loadSections() {
  const c = await loadDefaultContent();
  const areaName = Object.fromEntries(c.areas.map((a) => [a.slug, a.name]));
  const clean = (t) => String(t ?? '').replace(/[,.]$/, '');
  const profile = (e, i) => ({
    key: `events.${e.slug}`,
    label: e.title,
    note: [`#${i + 1}`, e.category, areaName[e.area] ?? e.area].filter(Boolean).join(' · '),
    path: `/profiles/${slugify(e.title) || e.slug}`,
    original: e.image,
    aspect: '4 / 5',
  });
  const page = (key, label, original, aspect, path) => ({ key, label, original, aspect, path });

  const sections = [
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
      note: 'The first profiles on the home page, as large cards. Heading, profiles and photos are all edited on their own page.',
      path: '/',
      managed: '/focus', // edited on the admin panel's "Profiles in focus" page, not here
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
      id: 'wider-view',
      page: 'Home page',
      title: c.home.secondary.title,
      note: 'The first 10 profiles in defaultContent.js, as smaller cards lower on the home page.',
      path: '/',
      slots: c.events.slice(0, 10).map((e, i) => profile(e, i)),
    },
    {
      id: 'profiles-only',
      page: 'Profiles page',
      title: 'Profiles page only',
      note: 'Profiles 11 onwards in defaultContent.js. They appear on the Profiles page but not on the home page.',
      path: '/profiles',
      slots: c.events.slice(10).map((e, i) => profile(e, i + 10)),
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
  return sections.filter((s) => s.slots.length || s.managed);
}

export async function loadSlots() {
  return (await loadSections()).flatMap((s) => s.slots);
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
