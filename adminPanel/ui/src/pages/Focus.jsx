import { useEffect, useMemo, useState } from 'react';
import { SITE_URL } from '../api.js';
import { useContent, useToast } from '../state.jsx';
import {
  Button, Confirm, ErrorList, ImageField, Modal, PageHeader, SaveBar, Select, TextArea, TextInput, Thumb, move, slugify, uniqueSlug,
} from '../components/kit.jsx';

const MAX = 6;
const EMPTY = {
  heading: { eyebrow: '', title: 'Profiles in focus', text: '', linkLabel: 'View all profiles' },
  profiles: [],
};
const BLANK = { slug: '', title: '', category: '', date: '', area: '', entry: '', tag: '', image: '', imageAlt: '', style: '', details: [] };

function validate(p, taken) {
  const e = {};
  if (!p.image) e.image = 'Add a photo.';
  if (!p.title) e.title = 'Give the profile a name.';
  if (!p.category) e.category = 'Add a category.';
  if (!p.date) e.date = 'Add an age, e.g. 21 Year.';
  if (!p.area) e.area = 'Choose a location.';
  if (!p.style) e.style = 'Add a short description.';
  if (!p.slug) e.slug = 'Use at least one letter or number in the name.';
  else if (taken.has(p.slug)) e.slug = 'Another profile already uses this id. Try a slightly different name.';
  return e;
}

function ProfileEditor({ initial, taken, areas, categories, onCancel, onApply }) {
  const isNew = !initial;
  const [p, setP] = useState(() => ({ ...BLANK, ...initial, details: initial?.details ?? [] }));
  const [errors, setErrors] = useState({});
  const set = (k) => (v) => setP((x) => ({ ...x, [k]: v }));
  const areaName = areas.find((a) => a.slug === p.area)?.name ?? 'the location';

  // The id is fixed when the profile is created (photos and old links use it); the URL always follows the name.
  const setTitle = (v) => setP((x) => ({ ...x, title: v, ...(isNew ? { slug: uniqueSlug(slugify(v), taken) } : {}) }));

  const apply = () => {
    const clean = {
      ...p,
      title: p.title.trim(),
      category: p.category.trim(),
      date: p.date.trim(),
      entry: p.entry.trim(),
      tag: p.tag.trim().toUpperCase(),
      imageAlt: p.imageAlt.trim(),
      style: p.style.trim().replace(/\.$/, ''),
      details: p.details.map((d) => d.trim()).filter(Boolean),
    };
    const errs = validate(clean, taken);
    setErrors(errs);
    if (!Object.keys(errs).length) onApply(clean);
  };

  return (
    <Modal
      title={isNew ? 'Add a profile to “Profiles in focus”' : `Edit “${initial.title}”`}
      onClose={onCancel}
      size="lg"
      footer={
        <>
          <span className="foot-note">Changes go live when you press “Save &amp; publish”.</span>
          <Button onClick={onCancel}>Cancel</Button>
          <Button tone="primary" onClick={apply}>{isNew ? 'Add to section' : 'Apply changes'}</Button>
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
          <TextInput label="Category" value={p.category} onChange={set('category')} error={errors.category} maxLength={40} list="focus-categories" />
          <datalist id="focus-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          <TextInput label="Age" value={p.date} onChange={set('date')} error={errors.date} maxLength={20} placeholder="e.g. 21 Year" hint="Shown exactly as typed." />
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
            rows={5}
            hint="Shown on the profile's page under “A closer look”. Separate paragraphs with a blank line."
          />
        </div>
      </div>
    </Modal>
  );
}

export default function FocusPage() {
  const { focus, siteInfo, saveFocus } = useContent();
  const toast = useToast();
  const saved = focus ?? EMPTY;
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);
  const [editing, setEditing] = useState(null); // { index } — index null = new profile
  const [confirmRemove, setConfirmRemove] = useState(null);

  // Pick up saves, restores and resets.
  useEffect(() => setDraft(focus ?? EMPTY), [focus]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return undefined;
    const guard = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  const { areas, codeProfiles } = siteInfo;
  const areaName = (slug) => areas.find((a) => a.slug === slug)?.name ?? `⚠ unknown location “${slug}”`;
  const list = draft.profiles;
  const categories = useMemo(() => [...new Set(list.map((p) => p.category).filter(Boolean))].sort(), [list]);
  const takenFor = (index) =>
    new Set([...codeProfiles.map((p) => p.slug), ...list.filter((_, i) => i !== index).map((p) => p.slug)]);

  const setHeading = (k) => (v) => setDraft((d) => ({ ...d, heading: { ...d.heading, [k]: v } }));
  const setProfiles = (profiles) => setDraft((d) => ({ ...d, profiles }));
  const savedProfiles = new Set(saved.profiles.map((p) => JSON.stringify(p)));

  const commit = async () => {
    setSaving(true);
    setErrors([]);
    try {
      await saveFocus(draft);
      toast('Saved — “Profiles in focus” is updated on the website.');
    } catch (e) {
      setErrors(e.details?.length ? e.details : [e.message]);
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Profiles in focus"
        intro="The first section of profiles on the home page. Everything here — the heading and up to 6 profiles with their photos — is managed only in this admin panel. Each profile also gets its own page and appears first on the Profiles page."
        actions={<a className="btn btn-default" href={SITE_URL} target="_blank" rel="noreferrer">View home page ↗</a>}
      />
      <ErrorList errors={errors} />

      <section className="card">
        <header className="card-head">
          <h2>Section heading</h2>
          <p>The text above the profile cards.</p>
        </header>
        <div className="card-body form-grid">
          <TextInput label="Small heading above the title" value={draft.heading.eyebrow} onChange={setHeading('eyebrow')} maxLength={80} placeholder="e.g. THE EDIT · 01—06" />
          <TextInput label="Title" value={draft.heading.title} onChange={setHeading('title')} maxLength={80} />
          <TextArea label="Introduction" value={draft.heading.text} onChange={setHeading('text')} rows={2} maxLength={400} />
          <TextInput label="Link text (to the Profiles page)" value={draft.heading.linkLabel} onChange={setHeading('linkLabel')} maxLength={40} />
        </div>
      </section>

      <section className="card">
        <header className="card-head photo-section-head">
          <div>
            <h2>Profiles</h2>
            <p>Shown in this order as large cards. {list.length ? '' : 'With no profiles the section is hidden on the website.'}</p>
          </div>
          <div className="photo-section-meta">
            <span className={`pill ${list.length >= MAX ? 'pill-gold' : 'pill-outline'}`}>{list.length} of {MAX}</span>
            <Button tone="primary" disabled={list.length >= MAX} onClick={() => setEditing({ index: null })}>+ Add profile</Button>
          </div>
        </header>
        <div className="card-body">
          <ol className="rows">
            {list.map((p, i) => {
              const changed = !savedProfiles.has(JSON.stringify(p));
              return (
                <li key={p.slug} className={`row${changed ? ' is-unsaved' : ''}`}>
                  <span className="row-num">{String(i + 1).padStart(2, '0')}</span>
                  <Thumb src={p.image} alt="" />
                  <div className="row-main">
                    <b>{p.title}</b>
                    <span>{[p.category, p.date, areaName(p.area), p.entry].filter(Boolean).join(' · ')}</span>
                    <span>
                      {changed ? <span className="pill pill-rose">Not saved yet</span> : null}
                      {p.tag ? <span className="pill pill-outline">{p.tag}</span> : null}
                    </span>
                  </div>
                  <div className="row-actions">
                    <button className="icon-btn" title="Move up" aria-label={`Move ${p.title} up`} disabled={i === 0} onClick={() => setProfiles(move(list, i, i - 1))}>↑</button>
                    <button className="icon-btn" title="Move down" aria-label={`Move ${p.title} down`} disabled={i === list.length - 1} onClick={() => setProfiles(move(list, i, i + 1))}>↓</button>
                    <Button onClick={() => setEditing({ index: i })}>Edit</Button>
                    <a className="btn btn-default" href={`${SITE_URL}/profiles/${slugify(p.title)}`} target="_blank" rel="noreferrer">View ↗</a>
                    <Button tone="ghost-danger" onClick={() => setConfirmRemove(i)}>Remove</Button>
                  </div>
                </li>
              );
            })}
            {!list.length ? <li className="empty">No profiles yet. Add up to {MAX}.</li> : null}
          </ol>
        </div>
      </section>

      {editing ? (
        <ProfileEditor
          initial={editing.index == null ? null : list[editing.index]}
          taken={takenFor(editing.index)}
          areas={areas}
          categories={categories}
          onCancel={() => setEditing(null)}
          onApply={(p) => {
            setProfiles(editing.index == null ? [...list, p] : list.map((x, i) => (i === editing.index ? p : x)));
            setEditing(null);
          }}
        />
      ) : null}

      {confirmRemove != null ? (
        <Confirm
          title="Remove this profile?"
          message={`“${list[confirmRemove].title}” and its page will be removed from the website when you publish. Undo with “Discard” before publishing, or afterwards from History.`}
          confirmLabel="Remove"
          onCancel={() => setConfirmRemove(null)}
          onConfirm={() => {
            setProfiles(list.filter((_, i) => i !== confirmRemove));
            setConfirmRemove(null);
          }}
        />
      ) : null}

      <SaveBar dirty={dirty} saving={saving} onSave={commit} onDiscard={() => setDraft(saved)} />
    </>
  );
}
