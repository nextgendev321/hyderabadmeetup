import { z } from 'zod';

const slug = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens only');

const text = (max, min = 0) => z.string().trim().min(min, 'Required').max(max, `Keep this under ${max} characters`);

/** Images may be our own uploads or absolute http(s) URLs — never javascript:, data:, etc. */
export const imageUrl = z
  .string()
  .trim()
  .min(1, 'Add an image')
  .max(2000)
  .refine((v) => /^\/uploads\/[\w.-]+$/.test(v) || /^https?:\/\/[^\s"'<>]+$/i.test(v), 'Must be an uploaded image or an http(s) URL');

export const eventSchema = z.object({
  slug,
  title: text(80, 1),
  category: text(40, 1),
  date: text(20, 1),
  area: slug,
  entry: text(40).optional().default(''),
  tag: text(30).optional().default(''),
  image: imageUrl,
  imageAlt: text(200).optional().default(''),
  style: text(300, 1),
  details: z.array(text(1500)).max(6).optional().default([]),
});

export const areaSchema = z.object({
  slug,
  name: text(60, 1),
  short: text(120, 1),
  story: text(2500, 1),
  nearby: z.array(slug).max(6).default([]),
});

const navLink = z.object({ label: text(40, 1), to: z.string().trim().regex(/^\/[\w\-/]*$/, 'Must be a site path like /events') });

export const siteSchema = z
  .object({
    name: text(60, 1),
    brandFirst: text(30, 1),
    brandSecond: text(30, 1),
    mark: text(4, 1),
    orb: text(4, 1),
    tagline: text(60),
    city: text(40, 1),
    region: text(40),
    phoneDisplay: text(30, 1),
    phoneHref: z.string().trim().regex(/^\+?\d{6,15}$/, 'Digits only, with optional leading +'),
    whatsappNumber: z.string().trim().regex(/^\d{6,15}$/, 'Digits only, including country code (e.g. 919876543210)'),
    whatsappGreeting: text(300),
    whatsappTeamText: text(300),
    enquireLabel: text(30, 1),
    footerBlurb: text(300),
    footerNote: text(200),
    copyright: text(100),
    bottomNote: text(200),
    nav: z.array(navLink).max(10),
    footerExplore: z.array(navLink).max(10),
    footerAreas: z.array(slug).max(10),
    ageGate: z
      .object({
        enabled: z.boolean(),
        mark: text(4),
        eyebrow: text(80),
        titleLine1: text(60),
        titleEm: text(60),
        text: text(400),
        acceptLabel: text(60, 1),
        declineLabel: text(60, 1),
        small: text(200),
        declineUrl: z.string().trim().url(),
      })
      .passthrough(),
    contactStrip: z.object({}).passthrough(),
  })
  .passthrough();

/** Home and pages hold many small copy blocks; validate structure loosely but reject unsafe image URLs. */
const looseObject = z.record(z.any());

function checkImages(obj, ctx, trail = []) {
  if (Array.isArray(obj)) return obj.forEach((v, i) => checkImages(v, ctx, [...trail, i]));
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'image' && typeof v === 'string') {
        const r = imageUrl.safeParse(v);
        if (!r.success) ctx.addIssue({ code: 'custom', path: [...trail, k], message: r.error.issues[0].message });
      } else checkImages(v, ctx, [...trail, k]);
    }
  }
}
const withImageCheck = (schema) => schema.superRefine((v, ctx) => checkImages(v, ctx));

export const sectionSchemas = {
  site: siteSchema,
  home: withImageCheck(looseObject),
  pages: withImageCheck(looseObject),
  events: z.array(eventSchema).max(300),
  areas: z.array(areaSchema).min(1, 'Keep at least one location').max(100),
};

const dupes = (list) => list.filter((s, i) => list.indexOf(s) !== i);

/** Cross-section rules: unique slugs and no references to locations that don't exist. */
export function crossCheck(data) {
  const problems = [];
  const areaSlugs = data.areas.map((a) => a.slug);
  const eventSlugs = data.events.map((e) => e.slug);
  for (const d of new Set(dupes(areaSlugs))) problems.push(`Two locations share the URL slug "${d}"`);
  for (const d of new Set(dupes(eventSlugs))) problems.push(`Two events share the URL slug "${d}"`);
  const known = new Set(areaSlugs);
  for (const e of data.events) if (!known.has(e.area)) problems.push(`Event "${e.title}" uses a location that doesn't exist ("${e.area}")`);
  for (const a of data.areas) for (const n of a.nearby) if (!known.has(n)) problems.push(`Location "${a.name}" lists an unknown nearby location ("${n}")`);
  for (const f of data.site.footerAreas ?? []) if (!known.has(f)) problems.push(`Footer links to an unknown location ("${f}")`);
  return problems;
}

export function formatZod(error) {
  return error.issues.map((i) => `${i.path.join(' › ') || 'value'}: ${i.message}`);
}
