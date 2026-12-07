import { useState } from 'react';
import { SITE_URL } from '../api.js';
import { ImageField, Modal, Select, TextArea, TextInput, slugify, uniqueSlug } from './kit.jsx';

/** Keep in step with MIN_AGE in server/schemas.js. */
export const MIN_AGE = 18;
/** Keep in step with profileSchema.details in server/schemas.js. */
const MAX_PARAGRAPHS = 6;
export const BLANK_PROFILE = { slug: '', title: '', category: '', date: '', area: '', entry: '', tag: '', image: '', imageAlt: '', style: '', details: [] };

const ageOf = (date) => Number(String(date ?? '').match(/\d+/)?.[0]);

export function validateProfile(p, taken) {
  const e = {};
  if (!p.image) e.image = 'Add a photo.';
  if (!p.title) e.title = 'Give the profile a name.';
  if (!p.category) e.category = 'Add a category.';
  if (!p.date) e.date = 'Add an age, e.g. 21 Year.';
  else if (!(ageOf(p.date) >= MIN_AGE && ageOf(p.date) < 100)) e.date = `Must be an age of ${MIN_AGE} or over, e.g. 21 Year.`;
  if (!p.area) e.area = 'Choose a location.';
  if (!p.style) e.style = 'Add a short description.';
  if (p.details.length > MAX_PARAGRAPHS) e.details = `Use at most ${MAX_PARAGRAPHS} paragraphs (there are ${p.details.length}).`;
  else if (p.details.some((d) => d.length > 1500)) e.details = 'Keep each paragraph under 1500 characters.';
  if (!p.slug) e.slug = 'Use at least one letter or number in the name.';
  else if (taken.has(p.slug)) e.slug = 'Another profile already uses this id. Try a slightly different name.';
  return e;
}

/**
 * Add or edit one profile. `taken` = ids used by every other profile on the site.
 * `onApply(profile)` publishes it and returns a promise; the editor stays open (showing the error) if that fails.
 */
export default function ProfileEditor({ initial, taken, areas, categories, title, alsoPublishes, onCancel, onApply }) {
  const isNew = !initial?.slug;
  const [p, setP] = useState(() => ({ ...BLANK_PROFILE, ...initial, details: initial?.details ?? [] }));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const set = (k) => (v) => setP((x) => ({ ...x, [k]: v }));
  const areaName = areas.find((a) => a.slug === p.area)?.name ?? 'the location';
  const listId = `categories-${isNew ? 'new' : p.slug}`;

  // The id is fixed when the profile is created (photos and old links use it); the URL always follows the name.
  const setTitle = (v) => setP((x) => ({ ...x, title: v, ...(isNew ? { slug: uniqueSlug(slugify(v), taken) } : {}) }));

  const apply = async () => {
    const clean = {
      ...p,
      title: p.title.trim(),
      category: p.category.trim(),
      date: p.date.trim(),
      entry: (p.entry ?? '').trim(),
      tag: (p.tag ?? '').trim().toUpperCase(),
      imageAlt: (p.imageAlt ?? '').trim(),
      style: p.style.trim().replace(/\.$/, ''),
      details: p.details.map((d) => d.trim()).filter(Boolean),
    };
    const errs = validateProfile(clean, taken);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setFailed('');
    try {
      await onApply(clean);
    } catch (e) {
      setFailed(e.details?.length ? e.details.join(' · ') : e.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title ?? (isNew ? 'Add a profile' : `Edit “${initial.title}”`)}
      onClose={busy ? () => {} : onCancel}
      size="lg"
      footer={
        <>
          {failed ? <span className="foot-note field-error" role="alert">Not saved: {failed}</span> : <span className="foot-note">{alsoPublishes ? 'Saving puts this — and your other unsaved changes on this page — on the website straight away.' : 'Saving puts this on the website straight away.'}</span>}
          <button type="button" className="btn btn-default" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={apply} disabled={busy}>{busy ? 'Publishing…' : 'Save & publish'}</button>
        </>
      }
    >
      <div className="editor-grid">
        <div className="editor-media">
          <ImageField label="Photo" value={p.image} onChange={set('image')} error={errors.image} aspect="4 / 5" />
          <TextInput
            label="Photo description (for screen readers)"
            value={p.imageAlt}
            onChange={set('imageAlt')}
            maxLength={200}
            placeholder={`${p.title || 'Profile'}, ${p.category.toLowerCase() || 'profile'} in ${areaName}`}
            hint="Optional — a sensible description is used if left blank."
          />
        </div>
        <div className="editor-fields">
          <TextInput
            label="Profile name"
            value={p.title}
            onChange={setTitle}
            error={errors.title || errors.slug}
            maxLength={80}
            wide
            autoFocus
            hint={`Page address: ${SITE_URL}/profiles/${slugify(p.title) || '…'}`}
          />
          <TextInput label="Category" value={p.category} onChange={set('category')} error={errors.category} maxLength={40} list={listId} />
          <datalist id={listId}>{categories.map((c) => <option key={c} value={c} />)}</datalist>
          <TextInput
            label="Age"
            value={p.date}
            onChange={set('date')}
            error={errors.date}
            maxLength={20}
            placeholder="e.g. 21 Year"
            hint={`Shown exactly as typed. Must be ${MIN_AGE} or over.`}
          />
          <Select
            label="Location"
            value={p.area}
            onChange={set('area')}
            error={errors.area}
            options={[{ value: '', label: 'Choose a location…' }, ...areas.map((a) => ({ value: a.slug, label: a.name }))]}
          />
          <TextInput label="Entry / price (optional)" value={p.entry} onChange={set('entry')} maxLength={40} />
          <TextInput label="Photo tag (optional)" value={p.tag} onChange={set('tag')} maxLength={30} hint="Small label in the corner of the photo." />
          <TextArea
            label="Short description"
            value={p.style}
            onChange={set('style')}
            error={errors.style}
            rows={2}
            maxLength={300}
            hint={`Reads as: “${p.title || 'Profile name'} is presented as ${p.style || '…'}.”`}
          />
          <TextArea
            label="Detailed write-up (optional)"
            value={p.details.join('\n\n')}
            onChange={(v) => set('details')(v.split(/\n\s*\n/))}
            error={errors.details}
            rows={5}
            hint="Shown on the profile's page under “A closer look”. Separate paragraphs with a blank line (up to 6)."
          />
        </div>
      </div>
    </Modal>
  );
}
