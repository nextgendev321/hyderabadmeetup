import { loadDefaultContent, loadSlots, photosFromLegacy } from './slots.js';

/** How many profiles the home page's "Profiles in focus" section can show. */
export const FOCUS_MAX = 6;

export const DEFAULT_HEADING = { eyebrow: 'THE EDIT', title: 'Profiles in focus', text: '', linkLabel: 'View all profiles' };

/**
 * The small heading is stored without its count: the website adds " · 01—06" from the number of chosen profiles.
 * Older saves typed the count in by hand ("THE EDIT · 01—06"), so it is stripped off here.
 */
export const stripCount = (eyebrow) =>
  String(eyebrow ?? '').replace(/\s*[·•|/-]?\s*\d{1,2}\s*[—–-]\s*\d{1,2}\s*$/, '').trim();

const PROFILE_FIELDS = ['slug', 'title', 'category', 'date', 'area', 'entry', 'tag', 'image', 'imageAlt', 'style', 'details'];
export const pickProfile = (e) => Object.fromEntries(PROFILE_FIELDS.map((k) => [k, e[k] ?? (k === 'details' ? [] : '')]));

/** The profiles written in defaultContent.js, with any photo replaced earlier on the Photos page. */
async function codeProfiles(photos = {}) {
  const c = await loadDefaultContent();
  return c.events.map((e) => pickProfile({ ...e, image: photos[`events.${e.slug}`] || e.image }));
}

/**
 * Brings stored data (current or from History) to the current shape:
 *   { photos, profiles: [every profile, in order], focus: { heading, slugs: [ids of up to 6 profiles for the home page] } }
 *
 * Older shapes are converted:
 *   - focus.profiles (full profiles that lived only in "Profiles in focus") join the profile list at the top and stay selected;
 *   - with no profile list yet, the list starts from `fallback.profiles` (restoring) or the profiles in defaultContent.js.
 */
export async function upgrade(data, fallback = null) {
  const photos = data?.photos ?? photosFromLegacy(data, await loadSlots());
  const oldFocus = Array.isArray(data?.focus?.profiles) ? data.focus.profiles.map(pickProfile) : null;

  let profiles = Array.isArray(data?.profiles) ? data.profiles : Array.isArray(fallback?.profiles) ? fallback.profiles : await codeProfiles(photos);
  if (oldFocus) {
    const moved = new Set(oldFocus.map((p) => p.slug));
    profiles = [...oldFocus, ...profiles.filter((p) => !moved.has(p.slug))];
  }

  const heading = { ...DEFAULT_HEADING, ...(data?.focus?.heading ?? fallback?.focus?.heading ?? {}) };
  heading.eyebrow = stripCount(heading.eyebrow);

  const known = new Set(profiles.map((p) => p.slug));
  const wanted = data?.focus?.slugs ?? oldFocus?.map((p) => p.slug) ?? fallback?.focus?.slugs ?? [];
  const slugs = [...new Set(wanted)].filter((s) => known.has(s)).slice(0, FOCUS_MAX);

  return { photos, profiles, focus: { heading, slugs } };
}

/** True when `data` is already in the current shape (nothing to convert). */
export const isCurrent = (data) =>
  Boolean(data?.photos && Array.isArray(data.profiles) && Array.isArray(data.focus?.slugs) && !data.focus.profiles);
