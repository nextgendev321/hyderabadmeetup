import { useMemo, useState } from 'react';
import { SITE_URL } from '../api.js';
import { useContent, useDraft } from '../state.jsx';
import {
  Button, Confirm, ErrorList, ImageField, Modal, PageHeader, SaveBar, Select, TextArea, TextInput, Thumb, move, slugify, uniqueSlug,
} from '../components/kit.jsx';

const placement = (i) =>
  i < 6 ? { label: `Home · Profiles in focus (${i + 1}/6)`, tone: 'gold' }
  : i < 16 ? { label: `Home · A wider point of view (${i - 5}/10)`, tone: 'rose' }
  : { label: 'Directory page only', tone: 'muted' };

const BLANK = { slug: '', title: '', category: '', age: '', area: '', entry: '', tag: '', image: '', imageAlt: '', style: '', details: [] };

function valiage(ev, events, editingIndex) {
  const e = {};
  if (!ev.image) e.image = 'Add an image.';
  if (!ev.title.trim()) e.title = 'Give the Profile a name.';
  if (!ev.category.trim()) e.category = 'Add a category, e.g. Live music.';
  if (!ev.age.trim()) e.age = 'Add a age, e.g. 14 Dec.';
  if (!ev.area) e.area = 'Choose a location.';
  if (!ev.style.trim()) e.style = 'Add a short description.';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(ev.slug)) e.slug = 'Lowercase letters, numbers and hyphens only.';
  else if (events.some((x, i) => i !== editingIndex && x.slug === ev.slug)) e.slug = 'Another Profile already uses this address.';
  return e;
}

function EventEditor({ initial, index, events, areas, onCancel, onApply }) {
  const isNew = index == null;
  const [ev, setEv] = useState(() => ({ ...BLANK, ...initial, details: initial?.details ?? [] }));
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState({});
  const set = (k) => (v) => setEv((p) => ({ ...p, [k]: v }));

  const categories = useMemo(() => [...new Set(events.map((e) => e.category))].sort(), [events]);
  const areaName = areas.find((a) => a.slug === ev.area)?.name ?? 'the location';

  const setTitle = (v) =>
    setEv((p) => {
      const next = { ...p, title: v };
      if (!slugTouched) {
        const taken = new Set(events.filter((_, i) => i !== index).map((x) => x.slug));
        next.slug = uniqueSlug(slugify(v), taken);
      }
      return next;
    });

  const apply = () => {
    const clean = {
      ...ev,
      title: ev.title.trim(),
      category: ev.category.trim(),
      age: ev.age.trim(),
      entry: ev.entry.trim(),
      tag: ev.tag.trim().toUpperCase(),
      style: ev.style.trim().replace(/\.$/, ''),
      details: ev.details.map((d) => d.trim()).filter(Boolean),
    };
    const errs = valiage(clean, events, index);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onApply(clean);
  };

  return (
    <Modal
      title={isNew ? 'Add Profile' : `Edit “${initial.title}”`}
      onClose={onCancel}
      size="lg"
      footer={
        <>
          <span className="foot-note">Changes go live when you press “Save &amp; publish”.</span>
          <Button onClick={onCancel}>Cancel</Button>
          <Button tone="primary" onClick={apply}>{isNew ? 'Add to list' : 'Apply changes'}</Button>
        </>
      }
    >
      <div className="editor-grid">
        <div className="editor-media">
          <ImageField value={ev.image} onChange={set('image')} error={errors.image} aspect="0.79" />
          <TextInput label="Image description (for screen readers)" value={ev.imageAlt} onChange={set('imageAlt')} placeholder={`${ev.title || 'Profile'}, ${ev.category.toLowerCase() || 'profile'} in ${areaName}`} hint="Optional — a sensible description is generated if left blank." />
        </div>
        <div className="editor-fields">
          <TextInput label="Profile name" value={ev.title} onChange={setTitle} error={errors.title} maxLength={80} wide autoFocus placeholder="e.g. Winter Music Night" />
          <TextInput label="Category" value={ev.category} onChange={set('category')} error={errors.category} maxLength={40} list="event-categories" placeholder="e.g. Live music" />
          <datalist id="event-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          <TextInput label="Age" value={ev.age} onChange={set('age')} error={errors.age} maxLength={20} placeholder="e.g. 14 Dec" hint="Shown exactly as typed." />
          <Select
            label="Location"
            value={ev.area}
            onChange={set('area')}
            error={errors.area}
            options={[{ value: '', label: 'Choose a location…' }, ...areas.map((a) => ({ value: a.slug, label: a.name }))]}
          />
          {/* <TextInput label="Entry / price" value={ev.entry} onChange={set('entry')} maxLength={40} placeholder="e.g. ₹299 entry or Free entry" /> */}
          <TextInput label="Image tag (optional)" value={ev.tag} onChange={set('tag')} maxLength={30} placeholder="e.g. LIMITED PASSES" hint="Small label in the corner of the photo." />
          <TextArea
            label="Short description"
            value={ev.style}
            onChange={set('style')}
            error={errors.style}
            rows={2}
            maxLength={300}
            placeholder="an evening of local bands and singer-songwriters"
            hint={`Reads as: “${ev.title || 'Profile name'} is presented as ${ev.style || '…'}.”`}
          />
          <TextArea
            label="Detailed write-up (optional)"
            value={ev.details.join('\n\n')}
            onChange={(v) => set('details')(v.split(/\n\s*\n/))}
            rows={5}
            hint="Shown under “A closer look”. Separate paragraphs with a blank line. Leave empty to use the standard text."
          />
          <TextInput
            label="Page address"
            value={ev.slug}
            onChange={(v) => {
              setSlugTouched(true);
              set('slug')(slugify(v));
            }}
            error={errors.slug}
            wide
            hint={`${SITE_URL}/Profiles/${ev.slug || '…'}`}
          />
        </div>
      </div>
    </Modal>
  );
}

export default function EventsPage() {
  const { data } = useContent();
  const { draft, setDraft, dirty, saving, errors, commit, discard } = useDraft('events');
  const [editing, setEditing] = useState(null); // { index } | { index: null } for new
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [query, setQuery] = useState('');

  const areas = data.areas;
  const areaName = (slug) => areas.find((a) => a.slug === slug)?.name ?? `⚠ ${slug}`;
  const list = draft ?? [];
  const q = query.trim().toLowerCase();
  const visible = list
    .map((ev, i) => ({ ev, i }))
    .filter(({ ev }) => !q || [ev.title, ev.category, ev.age, areaName(ev.area)].some((s) => s.toLowerCase().includes(q)));

  return (
    <>
      <PageHeader
        title="Profile"
        intro="Each Profile has a photo, a name and details, and its own page on the website. The order here decides where profiles appear: the first 6 fill “Profile in focus” on the home page, the next 10 fill “A wider point of view”, and the rest appear on the Events page."
        actions={
          <>
            <a className="btn btn-default" href={`${SITE_URL}/events`} target="_blank" rel="noreferrer">View on site ↗</a>
            <Button tone="primary" onClick={() => setEditing({ index: null })}>+ Add Profile</Button>
          </>
        }
      />
      <ErrorList errors={errors} />

      <div className="toolbar">
        <input className="search" type="search" placeholder="Search Profiles…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="count">{list.length} Profiles</span>
      </div>

      <ol className="rows">
        {visible.map(({ ev, i }) => {
          const p = placement(i);
          return (
            <li key={ev.slug + i} className="row">
              <span className="row-num">{String(i + 1).padStart(2, '0')}</span>
              <Thumb src={ev.image} alt="" />
              <div className="row-main">
                <b>{ev.title}</b>
                <span>{ev.category} · {ev.age} · {areaName(ev.area)}{ev.entry ? ` · ${ev.entry}` : ''}</span>
                <span className={`pill pill-${p.tone}`}>{p.label}</span>
                {ev.tag ? <span className="pill pill-outline">{ev.tag}</span> : null}
              </div>
              <div className="row-actions">
                <button className="icon-btn" title="Move up" aria-label={`Move ${ev.title} up`} disabled={i === 0 || !!q} onClick={() => setDraft(move(list, i, i - 1))}>↑</button>
                <button className="icon-btn" title="Move down" aria-label={`Move ${ev.title} down`} disabled={i === list.length - 1 || !!q} onClick={() => setDraft(move(list, i, i + 1))}>↓</button>
                <Button onClick={() => setEditing({ index: i })}>Edit</Button>
                <Button tone="ghost-danger" onClick={() => setConfirmDelete(i)}>Delete</Button>
              </div>
            </li>
          );
        })}
        {!visible.length ? <li className="empty">{q ? 'No Profiles match your search.' : 'No Profiles yet. Add your first one.'}</li> : null}
      </ol>

      {editing ? (
        <EventEditor
          index={editing.index}
          initial={editing.index == null ? null : list[editing.index]}
          events={list}
          areas={areas}
          onCancel={() => setEditing(null)}
          onApply={(ev) => {
            setDraft(editing.index == null ? [...list, ev] : list.map((x, i) => (i === editing.index ? ev : x)));
            setEditing(null);
          }}
        />
      ) : null}

      {confirmDelete != null ? (
        <Confirm
          title="Delete event?"
          message={`“${list[confirmDelete].title}” will be removed from the website when you publish. You can undo this before publishing with “Discard”, or afterwards from History.`}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            setDraft(list.filter((_, i) => i !== confirmDelete));
            setConfirmDelete(null);
          }}
        />
      ) : null}

      <SaveBar dirty={dirty} saving={saving} onSave={commit} onDiscard={discard} />
    </>
  );
}
