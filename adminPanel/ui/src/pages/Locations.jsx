import { useState } from 'react';
import { SITE_URL } from '../api.js';
import { useContent, useDraft } from '../state.jsx';
import { Button, Confirm, ErrorList, Modal, PageHeader, SaveBar, TextArea, TextInput, move, slugify, uniqueSlug } from '../components/kit.jsx';

const BLANK = { slug: '', name: '', short: '', story: '', nearby: [] };

function LocationEditor({ initial, index, areas, onCancel, onApply }) {
  const isNew = index == null;
  const [a, setA] = useState(() => ({ ...BLANK, ...initial, nearby: initial?.nearby ?? [] }));
  const [errors, setErrors] = useState({});
  const set = (k) => (v) => setA((p) => ({ ...p, [k]: v }));
  const others = areas.filter((_, i) => i !== index);

  const apply = () => {
    const clean = { ...a, name: a.name.trim(), short: a.short.trim(), story: a.story.trim() };
    if (isNew) clean.slug = uniqueSlug(slugify(clean.name), new Set(areas.map((x) => x.slug)));
    const e = {};
    if (!clean.name) e.name = 'Give the location a name.';
    if (!clean.short) e.short = 'Add a one-line description.';
    if (!clean.story) e.story = 'Add a short guide paragraph.';
    setErrors(e);
    if (!Object.keys(e).length) onApply(clean);
  };

  const toggleNearby = (slug) =>
    setA((p) => ({ ...p, nearby: p.nearby.includes(slug) ? p.nearby.filter((s) => s !== slug) : [...p.nearby, slug].slice(0, 6) }));

  return (
    <Modal
      title={isNew ? 'Add location' : `Edit “${initial.name}”`}
      onClose={onCancel}
      size="md"
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button tone="primary" onClick={apply}>{isNew ? 'Add to list' : 'Apply changes'}</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextInput label="Name" value={a.name} onChange={set('name')} error={errors.name} maxLength={60} autoFocus placeholder="e.g. Banjara Hills" />
        <TextInput
          label="One-line description"
          value={a.short}
          onChange={set('short')}
          error={errors.short}
          maxLength={120}
          placeholder="e.g. Arts, dining, and central-west Hyderabad"
          hint="Shown on location cards and as the guide heading."
        />
        <TextArea label="Local guide" value={a.story} onChange={set('story')} error={errors.story} rows={6} maxLength={2500} hint="A paragraph about the neighbourhood, shown on its page." />
        <div className="field field-wide">
          <span className="label">Nearby locations (up to 6)</span>
          <div className="chips">
            {others.map((o) => (
              <button key={o.slug} type="button" className={`chip${a.nearby.includes(o.slug) ? ' is-on' : ''}`} onClick={() => toggleNearby(o.slug)} aria-pressed={a.nearby.includes(o.slug)}>
                {o.name}
              </button>
            ))}
          </div>
          <small className="field-hint">Shown as “Nearby guides” at the bottom of the location page.</small>
        </div>
        {!isNew ? <p className="field-hint field-wide">Page address: {SITE_URL}/locations/{a.slug}</p> : null}
      </div>
    </Modal>
  );
}

export default function LocationsPage() {
  const { data } = useContent();
  const { draft, setDraft, dirty, saving, errors, commit, discard } = useDraft('areas');
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [blocked, setBlocked] = useState(null);
  const list = draft ?? [];

  const usage = (slug) => {
    const events = data.events.filter((e) => e.area === slug).map((e) => e.title);
    const nearbyOf = list.filter((a) => a.slug !== slug && a.nearby.includes(slug)).map((a) => a.name);
    const footer = data.site.footerAreas.includes(slug);
    return { events, nearbyOf, footer };
  };

  const askDelete = (i) => {
    const u = usage(list[i].slug);
    if (u.events.length || u.footer) setBlocked({ name: list[i].name, ...u });
    else setPendingDelete(i);
  };

  return (
    <>
      <PageHeader
        title="Locations"
        intro="Neighbourhood guides. The first 6 appear in “Hyderabad, by neighbourhood” on the home page; all of them appear on the Locations page."
        actions={
          <>
            <a className="btn btn-default" href={`${SITE_URL}/locations`} target="_blank" rel="noreferrer">View on site ↗</a>
            <Button tone="primary" onClick={() => setEditing({ index: null })}>+ Add location</Button>
          </>
        }
      />
      <ErrorList errors={errors} />

      <ol className="rows">
        {list.map((a, i) => {
          const count = data.events.filter((e) => e.area === a.slug).length;
          return (
            <li key={a.slug} className="row">
              <span className="row-num">{String(i + 1).padStart(2, '0')}</span>
              <div className="row-main">
                <b>{a.name}</b>
                <span>{a.short}</span>
                <span className={`pill ${i < 6 ? 'pill-gold' : 'pill-muted'}`}>{i < 6 ? 'Shown on home page' : 'Locations page only'}</span>
                <span className="pill pill-outline">{count} {count === 1 ? 'event' : 'events'}</span>
              </div>
              <div className="row-actions">
                <button className="icon-btn" aria-label={`Move ${a.name} up`} disabled={i === 0} onClick={() => setDraft(move(list, i, i - 1))}>↑</button>
                <button className="icon-btn" aria-label={`Move ${a.name} down`} disabled={i === list.length - 1} onClick={() => setDraft(move(list, i, i + 1))}>↓</button>
                <Button onClick={() => setEditing({ index: i })}>Edit</Button>
                <Button tone="ghost-danger" onClick={() => askDelete(i)} disabled={list.length <= 1}>Delete</Button>
              </div>
            </li>
          );
        })}
      </ol>

      {editing ? (
        <LocationEditor
          index={editing.index}
          initial={editing.index == null ? null : list[editing.index]}
          areas={list}
          onCancel={() => setEditing(null)}
          onApply={(a) => {
            setDraft(editing.index == null ? [...list, a] : list.map((x, i) => (i === editing.index ? a : x)));
            setEditing(null);
          }}
        />
      ) : null}

      {pendingDelete != null ? (
        <Confirm
          title="Delete location?"
          message={`“${list[pendingDelete].name}” and its guide page will be removed when you publish. It will also be removed from other locations’ “nearby” lists.`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const slug = list[pendingDelete].slug;
            setDraft(list.filter((_, i) => i !== pendingDelete).map((a) => ({ ...a, nearby: a.nearby.filter((n) => n !== slug) })));
            setPendingDelete(null);
          }}
        />
      ) : null}

      {blocked ? (
        <Modal title={`“${blocked.name}” is still in use`} onClose={() => setBlocked(null)} size="sm" footer={<Button tone="primary" onClick={() => setBlocked(null)}>OK</Button>}>
          <div className="confirm-text">
            <p>Move these to another location first, then delete it:</p>
            <ul>
              {blocked.events.map((t) => <li key={t}>Event: {t}</li>)}
              {blocked.footer ? <li>Footer “Popular areas” (Site settings)</li> : null}
            </ul>
          </div>
        </Modal>
      ) : null}

      <SaveBar dirty={dirty} saving={saving} onSave={commit} onDiscard={discard} />
    </>
  );
}
