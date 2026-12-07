import { z } from 'zod';

/** Images may be our own uploads or absolute http(s) URLs — never javascript:, data:, etc. */
export const imageUrl = z
  .string()
  .trim()
  .min(1, 'Add an image')
  .max(2000)
  .refine((v) => /^\/uploads\/[\w.-]+$/.test(v) || /^https?:\/\/[^\s"'<>]+$/i.test(v), 'Must be an uploaded image or an http(s) URL');

/** Replacement photos, keyed by slot (see slots.js). A missing key means "use the photo in the code". */
export const photosSchema = z
  .record(
    z.string().regex(/^(home\.hero|home\.experience|pages\.about|events\.[a-z0-9]+(?:-[a-z0-9]+)*)$/, 'Unknown photo'),
    imageUrl,
  )
  .refine((p) => Object.keys(p).length <= 500, 'Too many photos');

export function formatZod(error) {
  return error.issues.map((i) => `${i.path.join(' › ') || 'value'}: ${i.message}`);
}

const slug = z
  .string()
  .trim()
  .min(1, 'Required')
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens only');
const text = (max, min = 0) => z.string().trim().min(min, 'Required').max(max, `Keep this under ${max} characters`);

/** Ages are free text like "21 Year", but must start with an age of at least 18. */
export const MIN_AGE = 18;
const age = text(20, 1).refine((v) => {
  const n = Number(v.match(/\d+/)?.[0]);
  return Number.isFinite(n) && n >= MIN_AGE && n < 100;
}, `Must be an age of ${MIN_AGE} or over, e.g. 21 Year`);

/** A profile on the site (same shape as profiles in landingPage/src/content/defaultContent.js). */
export const profileSchema = z.object({
  slug,
  title: text(80, 1),
  category: text(40, 1),
  date: age, // shown as "Age" on the site
  area: slug,
  entry: text(40).optional().default(''),
  tag: text(30).optional().default(''),
  image: imageUrl,
  imageAlt: text(200).optional().default(''),
  style: text(300, 1),
  details: z.array(text(1500)).max(6).optional().default([]),
});

/** Everything on the admin panel's Profiles page: every profile, plus which of them (up to 6) the home page shows. */
export const profilesPageSchema = z.object({
  profiles: z.array(profileSchema).max(300, 'At most 300 profiles'),
  focus: z.object({
    heading: z.object({
      eyebrow: text(60), // the count (" · 01—06") is added by the website
      title: text(80, 1),
      text: text(400),
      linkLabel: text(40, 1),
    }),
    slugs: z.array(slug).max(6, 'The home page shows at most 6 profiles in focus'),
  }),
});
