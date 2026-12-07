import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SITE_URL } from '../api.js';
import { useContent, useToast } from '../state.jsx';
import { Button, ErrorList, ImageField, PageHeader, SaveBar, Thumb } from '../components/kit.jsx';

/** original = photo from the code · replaced = saved replacement · unsaved = changed here, not published yet */
function statusOf(key, draft, photos) {
  if ((draft[key] ?? null) !== (photos[key] ?? null)) return 'unsaved';
  return draft[key] ? 'replaced' : 'original';
}

const STATUS_LABEL = { original: 'Original', replaced: 'Replaced', unsaved: 'Not saved yet' };
const STATUS_PILL = { original: 'pill-muted', replaced: 'pill-gold', unsaved: 'pill-rose' };

function Slot({ slot, value, status, onChange, onUndo }) {
  return (
    <div className={`slot is-${status}`}>
      <div className="slot-head">
        <div>
          <b>{slot.label}</b>
          {slot.note ? <span>{slot.note}</span> : null}
        </div>
        <span className={`pill ${STATUS_PILL[status]}`}>{STATUS_LABEL[status]}</span>
      </div>
      <ImageField label={slot.label} value={value || slot.original} onChange={onChange} aspect={slot.aspect} />
      <div className="slot-actions">
        {status === 'unsaved' ? <Button onClick={onUndo}>Undo change</Button> : null}
        {value ? <Button onClick={() => onChange(null)}>Use original photo</Button> : null}
        {slot.path?.startsWith('/profiles/') ? (
          <a className="btn btn-default" href={SITE_URL + slot.path} target="_blank" rel="noreferrer">View profile ↗</a>
        ) : null}
      </div>
    </div>
  );
}

function useActiveSection(ids) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(`section-${id}`)).filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace('section-', ''));
      },
      { rootMargin: '-90px 0px -55% 0px' },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [ids.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return active;
}

export default function PhotosPage() {
  const { photos, focus, profiles, sections, save } = useContent();
  const focusProfiles = (focus?.slugs ?? []).map((s) => profiles.find((p) => p.slug === s)).filter(Boolean);
  const toast = useToast();
  const [draft, setDraft] = useState(photos);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);

  // Pick up saves, restores and resets.
  useEffect(() => setDraft(photos), [photos]);

  const shown = sections;
  const allSlots = useMemo(() => shown.flatMap((s) => s.slots), [shown]);
  const knownKeys = useMemo(() => new Set(allSlots.map((x) => x.key)), [allSlots]);
  const counts = (slots) => {
    const c = { replaced: 0, unsaved: 0 };
    for (const s of slots) {
      const st = statusOf(s.key, draft, photos);
      if (st !== 'original') c[st] += 1;
    }
    return c;
  };
  const total = counts(allSlots);
  const dirty = total.unsaved > 0;
  const active = useActiveSection(shown.map((s) => s.id));

  useEffect(() => {
    if (!dirty) return undefined;
    const guard = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  const setPhoto = (slot) => (url) =>
    setDraft((d) => {
      const next = { ...d };
      if (!url || url === slot.original) delete next[slot.key];
      else next[slot.key] = url;
      return next;
    });
  const undo = (slot) => () =>
    setDraft((d) => {
      const next = { ...d };
      if (photos[slot.key]) next[slot.key] = photos[slot.key];
      else delete next[slot.key];
      return next;
    });

  const commit = async () => {
    setSaving(true);
    setErrors([]);
    try {
      // Drop replacements for photos that no longer exist in the code (e.g. a removed profile).
      await save(Object.fromEntries(Object.entries(draft).filter(([k]) => knownKeys.has(k))));
      toast('Saved — the website now shows your photos.');
    } catch (e) {
      setErrors(e.details?.length ? e.details : [e.message]);
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const jump = (id) => document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const pages = [...new Set(shown.map((s) => s.page))];
  const managedList = () => focusProfiles;

  return (
    <>
      <PageHeader
        title="Photos"
        intro="Photos are grouped by where they appear on the website, top to bottom. Replace one, then press Save & publish. Profile photos are edited with the profiles on the Profiles page; text is edited in the landing page code (landingPage/src/content/defaultContent.js)."
        actions={<a className="btn btn-default" href={SITE_URL} target="_blank" rel="noreferrer">Open website ↗</a>}
      />
      <ErrorList errors={errors} />

      <nav className="section-nav" aria-label="Photo sections">
        {pages.map((p) => (
          <div key={p} className="section-nav-group">
            <span className="section-nav-page">{p}</span>
            {shown.filter((s) => s.page === p).map((s) => {
              const c = counts(s.slots);
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`section-chip${active === s.id ? ' is-active' : ''}${c.unsaved ? ' has-unsaved' : ''}`}
                  aria-current={active === s.id ? 'true' : undefined}
                  onClick={() => jump(s.id)}
                >
                  {s.title}
                  <small>{s.managed ? managedList(s).length : s.slots.length}</small>
                  {c.unsaved ? <i className="dot" title={`${c.unsaved} not saved yet`} /> : null}
                </button>
              );
            })}
          </div>
        ))}
        <span className="section-nav-summary">
          {allSlots.length} photos · {total.replaced} replaced{total.unsaved ? ` · ${total.unsaved} not saved yet` : ''}
        </span>
      </nav>

      {shown.map((s, i) => {
        if (s.managed) {
          const list = managedList(s);
          return (
            <section key={s.id} id={`section-${s.id}`} className={`card photo-section is-managed${active === s.id ? ' is-active' : ''}`}>
              <header className="card-head photo-section-head">
                <div>
                  <span className="section-kicker">
                    <b>{String(i + 1).padStart(2, '0')}</b> {s.page}
                  </span>
                  <h2>{focus?.heading?.title || s.title}</h2>
                  <p>{s.note}</p>
                </div>
                <div className="photo-section-meta">
                  <span className="pill pill-outline">{list.length} of 6 profiles</span>
                  <Link className="btn btn-primary" to={s.managed}>Edit on Profiles page →</Link>
                </div>
              </header>
              <div className="card-body managed-strip">
                {list.length ? list.map((p) => <Thumb key={p.slug} src={p.image} alt={p.title} />) : <span className="muted">No profiles chosen — the section is hidden on the website.</span>}
              </div>
            </section>
          );
        }
        const c = counts(s.slots);
        const single = s.slots.length === 1;
        return (
          <section
            key={s.id}
            id={`section-${s.id}`}
            className={`card photo-section${c.unsaved ? ' has-unsaved' : ''}${active === s.id ? ' is-active' : ''}`}
          >
            <header className="card-head photo-section-head">
              <div>
                <span className="section-kicker">
                  <b>{String(i + 1).padStart(2, '0')}</b> {s.page}
                </span>
                <h2>{s.title}</h2>
                <p>{s.note}</p>
              </div>
              <div className="photo-section-meta">
                <span className="pill pill-outline">{s.slots.length} photo{single ? '' : 's'}</span>
                {c.replaced ? <span className="pill pill-gold">{c.replaced} replaced</span> : null}
                {c.unsaved ? <span className="pill pill-rose">{c.unsaved} not saved yet</span> : null}
                <a className="btn btn-default" href={SITE_URL + s.path} target="_blank" rel="noreferrer">View on site ↗</a>
              </div>
            </header>
            <div className={`card-body slot-grid${single ? ' is-single' : ''}`}>
              {s.slots.map((slot) => (
                <Slot
                  key={slot.key}
                  slot={slot}
                  value={draft[slot.key]}
                  status={statusOf(slot.key, draft, photos)}
                  onChange={setPhoto(slot)}
                  onUndo={undo(slot)}
                />
              ))}
            </div>
          </section>
        );
      })}

      <SaveBar dirty={dirty} saving={saving} onSave={commit} onDiscard={() => setDraft(photos)} />
    </>
  );
}
