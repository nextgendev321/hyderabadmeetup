import { useEffect, useMemo, useState } from 'react';
import { SITE_URL } from '../api.js';
import { useContent, useToast } from '../state.jsx';
import { Button, Confirm, ErrorList, PageHeader, SaveBar, TextArea, TextInput, Thumb, move, slugify, uniqueSlug } from '../components/kit.jsx';
import ProfileEditor from '../components/ProfileEditor.jsx';

/** Keep in step with FOCUS_MAX in server/profiles.js and the landing page's ContentContext. */
const FOCUS_MAX = 6;
/** How many profiles "A wider point of view" shows on the home page (landingPage/src/pages/Home.jsx). */
const WIDER = 10;
const DEFAULT_FOCUS = { heading: { eyebrow: 'THE EDIT', title: 'Profiles in focus', text: '', linkLabel: 'View all profiles' }, slugs: [] };

const pad2 = (n) => String(n).padStart(2, '0');

/** The website's order: profiles chosen for the home page first (in their chosen order), then the rest. */
function siteOrder(profiles, slugs) {
  const bySlug = new Map(profiles.map((p) => [p.slug, p]));
  const chosen = slugs.map((s) => bySlug.get(s)).filter(Boolean);
  const picked = new Set(chosen.map((p) => p.slug));
  return { chosen, others: profiles.filter((p) => !picked.has(p.slug)) };
}

/** Profile page addresses, built the same way as withProfileUrls in landingPage/src/lib/utils.js. */
function siteUrls(list) {
  const used = new Set();
  const out = new Map();
  for (const p of list) {
    const root = slugify(p.title) || p.slug;
    let url = root;
    for (let n = 2; used.has(url); n += 1) url = `${root}-${n}`;
    used.add(url);
    out.set(p.slug, `${SITE_URL}/profiles/${url}`);
  }
  return out;
}

export default function ProfilesPage() {
  const { profiles, focus, siteInfo, saveProfiles } = useContent();
  const toast = useToast();
  const saved = useMemo(() => ({ profiles, focus: focus?.slugs ? focus : DEFAULT_FOCUS }), [profiles, focus]);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);
  const [editing, setEditing] = useState(null); // { slug } edit · { slug: null } new · { slug: null, copyOf } duplicate
  const [confirmRemove, setConfirmRemove] = useState(null); // slug
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const [show, setShow] = useState(''); // '' all · 'home' · 'rest'

  // Pick up saves and restores.
  useEffect(() => setDraft(saved), [saved]);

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

  const { areas } = siteInfo;
  const areaName = (slug) => areas.find((a) => a.slug === slug)?.name ?? `⚠ unknown location “${slug}”`;
  const { slugs } = draft.focus;
  const { chosen, others } = siteOrder(draft.profiles, slugs);
  const ordered = [...chosen, ...others];
  const savedOrder = siteOrder(saved.profiles, saved.focus.slugs);
  const urls = siteUrls([...savedOrder.chosen, ...savedOrder.others]);
  const savedJson = useMemo(() => new Map(saved.profiles.map((p) => [p.slug, JSON.stringify(p)])), [saved]);
  const categories = useMemo(() => [...new Set(draft.profiles.map((p) => p.category).filter(Boolean))].sort(), [draft.profiles]);
  const takenFor = (slug) => new Set(draft.profiles.filter((p) => p.slug !== slug).map((p) => p.slug));
  const full = slugs.length >= FOCUS_MAX;
  const eyebrowPreview = [draft.focus.heading.eyebrow.trim(), `01—${pad2(chosen.length)}`].filter(Boolean).join(' · ');

  /* ---------- Changes kept on this page until "Save & publish" ---------- */
  const setHeading = (k) => (v) => setDraft((d) => ({ ...d, focus: { ...d.focus, heading: { ...d.focus.heading, [k]: v } } }));
  const setSlugs = (next) => setDraft((d) => ({ ...d, focus: { ...d.focus, slugs: next } }));
  const setOthers = (next) => setDraft((d) => ({ ...d, profiles: [...chosen, ...next] }));
  const toggleHome = (slug) => {
    if (slugs.includes(slug)) setSlugs(slugs.filter((s) => s !== slug));
    else if (!full) setSlugs([...slugs, slug]);
  };

  /* ---------- Changes published straight away ---------- */
  const publish = async (next, message) => {
    setErrors([]);
    try {
      await saveProfiles(next.profiles, next.focus);
      toast(message);
    } catch (e) {
      setErrors(e.details?.length ? e.details : [e.message]);
      toast(e.message, 'error');
      throw e;
    }
  };

  const commit = async () => {
    setSaving(true);
    try {
      await publish(draft, 'Saved — the website is updated.');
    } catch {
      /* shown above */
    } finally {
      setSaving(false);
    }
  };

  const applyEdit = async (p) => {
    let list;
    if (editing.slug) list = draft.profiles.map((x) => (x.slug === editing.slug ? p : x));
    else {
      // A copy goes right after its original; a new profile goes first after the home page's chosen ones.
      const after = editing.copyOf ? draft.profiles.findIndex((x) => x.slug === editing.copyOf) + 1 : draft.profiles.indexOf(others[0]);
      const at = after < 0 ? draft.profiles.length : after;
      list = [...draft.profiles.slice(0, at), p, ...draft.profiles.slice(at)];
    }
    await publish({ ...draft, profiles: list }, `Saved — “${p.title}” is updated on the website.`);
    setEditing(null);
    if (!editing.slug) {
      setQuery('');
      setArea('');
      setShow('');
    }
  };

  const remove = async (slug) => {
    setConfirmRemove(null);
    const title = draft.profiles.find((p) => p.slug === slug)?.title;
    try {
      await publish(
        { profiles: draft.profiles.filter((p) => p.slug !== slug), focus: { ...draft.focus, slugs: slugs.filter((s) => s !== slug) } },
        `“${title}” was removed from the website.`,
      );
    } catch {
      /* shown above */
    }
  };

  const editorInitial = () => {
    if (editing.copyOf) {
      const src = draft.profiles.find((p) => p.slug === editing.copyOf);
      const title = `${src.title} (copy)`;
      return { ...src, slug: uniqueSlug(slugify(title), takenFor(null)), title };
    }
    return editing.slug ? draft.profiles.find((p) => p.slug === editing.slug) : null;
  };

  /* ---------- List ---------- */
  const q = query.trim().toLowerCase();
  const filtering = Boolean(q || area || show);
  const visible = ordered.filter((p) => {
    const home = slugs.includes(p.slug);
    if (show === 'home' && !home) return false;
    if (show === 'rest' && home) return false;
    if (area && p.area !== area) return false;
    return !q || [p.title, p.category, p.entry, p.tag, areaName(p.area)].join(' ').toLowerCase().includes(q);
  });
  const breakLabel = (pos) => {
    if (filtering) return null;
    if (pos === 0 && chosen.length) return 'Home page · Profiles in focus';
    if (pos === chosen.length) return 'Home page · A wider point of view';
    if (pos === chosen.length + WIDER) return 'Profiles page only';
    return null;
  };

  return (
    <>
      <PageHeader
        title="Profiles"
        intro="Every profile on the website, in the order they appear. Choose up to 6 for the home page's “Profiles in focus” with “Show on home page”. The next 10 fill “A wider point of view”; all of them are on the Profiles page."
        actions={<a className="btn btn-default" href={`${SITE_URL}/profiles`} target="_blank" rel="noreferrer">View Profiles page ↗</a>}
      />
      <ErrorList errors={errors} />

      <section className="card">
        <header className="card-head photo-section-head">
          <div>
            <h2>Home page · Profiles in focus</h2>
            <p>The large cards near the top of the home page. {chosen.length ? '' : 'With no profiles chosen the section is hidden.'}</p>
          </div>
          <div className="photo-section-meta">
            <span className={`pill ${full ? 'pill-gold' : 'pill-outline'}`}>{chosen.length} of {FOCUS_MAX} chosen</span>
            <a className="btn btn-default" href={SITE_URL} target="_blank" rel="noreferrer">View home page ↗</a>
          </div>
        </header>
        <div className="card-body">
          <div className="focus-strip">
            {Array.from({ length: FOCUS_MAX }, (_, i) => {
              const p = chosen[i];
              return p ? (
                <figure key={p.slug} className="focus-tile">
                  <Thumb src={p.image} alt="" />
                  <figcaption>
                    <b>{pad2(i + 1)}</b> {p.title}
                  </figcaption>
                  <div className="focus-tile-actions">
                    <button className="icon-btn" title="Move left" aria-label={`Move ${p.title} earlier`} disabled={i === 0} onClick={() => setSlugs(move(slugs, i, i - 1))}>←</button>
                    <button className="icon-btn" title="Move right" aria-label={`Move ${p.title} later`} disabled={i === chosen.length - 1} onClick={() => setSlugs(move(slugs, i, i + 1))}>→</button>
                    <button className="icon-btn" title="Take off the home page" aria-label={`Take ${p.title} off the home page`} onClick={() => toggleHome(p.slug)}>✕</button>
                  </div>
                </figure>
              ) : (
                <div key={`empty-${i}`} className="focus-tile is-empty">
                  <span>{pad2(i + 1)}</span>
                  <small>Empty — pick a profile below with “Show on home page”</small>
                </div>
              );
            })}
          </div>
          <div className="form-grid focus-heading">
            <TextInput
              label="Small heading"
              value={draft.focus.heading.eyebrow}
              onChange={setHeading('eyebrow')}
              maxLength={60}
              placeholder="e.g. THE EDIT"
              hint={`Shows as “${eyebrowPreview}” — the count follows the number of chosen profiles.`}
            />
            <TextInput label="Title" value={draft.focus.heading.title} onChange={setHeading('title')} maxLength={80} />
            <TextArea label="Introduction" value={draft.focus.heading.text} onChange={setHeading('text')} rows={2} maxLength={400} />
            <TextInput label="Link text (to the Profiles page)" value={draft.focus.heading.linkLabel} onChange={setHeading('linkLabel')} maxLength={40} />
          </div>
        </div>
      </section>

      <section className="card">
        <header className="card-head photo-section-head">
          <div>
            <h2>All profiles</h2>
            <p>In website order.{filtering ? ' Clear the search and filters to reorder.' : ''}</p>
          </div>
          <div className="photo-section-meta">
            <span className="pill pill-outline">{ordered.length} profile{ordered.length === 1 ? '' : 's'}</span>
            <Button tone="primary" onClick={() => setEditing({ slug: null })}>+ Add profile</Button>
          </div>
        </header>
        <div className="card-body">
          <div className="toolbar">
            <input className="search" type="search" placeholder="Search by name, category, location…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search profiles" />
            <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Filter by location">
              <option value="">All locations</option>
              {areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
            </select>
            <select value={show} onChange={(e) => setShow(e.target.value)} aria-label="Filter by home page">
              <option value="">On or off the home page</option>
              <option value="home">On the home page</option>
              <option value="rest">Not on the home page</option>
            </select>
            {filtering ? <span className="count">{visible.length} of {ordered.length}</span> : null}
          </div>
          <ol className="rows">
            {visible.map((p) => {
              const pos = ordered.indexOf(p);
              const home = slugs.indexOf(p.slug);
              const isHome = home >= 0;
              const oi = pos - chosen.length; // position among the profiles not on the home page
              const isNew = !savedJson.has(p.slug);
              const changed = isNew || savedJson.get(p.slug) !== JSON.stringify(p);
              const label = breakLabel(pos);
              return (
                <li key={p.slug} className={`row${changed ? ' is-unsaved' : ''}${isHome ? ' is-home' : ''}${label ? ' row-break' : ''}`} data-break={label ?? undefined}>
                  <span className="row-num">{pad2(pos + 1)}</span>
                  <Thumb src={p.image} alt="" />
                  <div className="row-main">
                    <b>{p.title}</b>
                    <span>{[p.category, p.date, areaName(p.area), p.entry].filter(Boolean).join(' · ')}</span>
                    <span>
                      {changed ? <span className="pill pill-rose">Not saved yet</span> : null}
                      {isHome ? <span className="pill pill-gold">Profiles in focus · {pad2(home + 1)}</span> : oi < WIDER ? <span className="pill pill-outline">A wider point of view</span> : null}
                      {p.tag ? <span className="pill pill-outline">{p.tag}</span> : null}
                    </span>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className={`btn ${isHome ? 'btn-primary' : 'btn-default'} home-toggle`}
                      aria-pressed={isHome}
                      disabled={!isHome && full}
                      title={!isHome && full ? `The home page already shows ${FOCUS_MAX}. Take one off first.` : undefined}
                      onClick={() => toggleHome(p.slug)}
                    >
                      {isHome ? '★ On home page' : '☆ Show on home page'}
                    </button>
                    <button
                      className="icon-btn"
                      title="Move up"
                      aria-label={`Move ${p.title} up`}
                      disabled={filtering || (isHome ? home === 0 : oi === 0)}
                      onClick={() => (isHome ? setSlugs(move(slugs, home, home - 1)) : setOthers(move(others, oi, oi - 1)))}
                    >↑</button>
                    <button
                      className="icon-btn"
                      title="Move down"
                      aria-label={`Move ${p.title} down`}
                      disabled={filtering || (isHome ? home === chosen.length - 1 : oi === others.length - 1)}
                      onClick={() => (isHome ? setSlugs(move(slugs, home, home + 1)) : setOthers(move(others, oi, oi + 1)))}
                    >↓</button>
                    <Button onClick={() => setEditing({ slug: p.slug })}>Edit</Button>
                    <Button onClick={() => setEditing({ slug: null, copyOf: p.slug })}>Duplicate</Button>
                    {urls.has(p.slug) ? (
                      <a className="btn btn-default" href={urls.get(p.slug)} target="_blank" rel="noreferrer">View ↗</a>
                    ) : null}
                    <Button tone="ghost-danger" onClick={() => setConfirmRemove(p.slug)}>Remove</Button>
                  </div>
                </li>
              );
            })}
            {!ordered.length ? <li className="empty">No profiles yet. Add one to show it on the website.</li> : null}
            {ordered.length && !visible.length ? <li className="empty">No profiles match.</li> : null}
          </ol>
        </div>
      </section>

      {editing ? (
        <ProfileEditor
          initial={editorInitial()}
          taken={takenFor(editing.slug)}
          areas={areas}
          categories={categories}
          title={editing.copyOf ? `Duplicate “${draft.profiles.find((p) => p.slug === editing.copyOf)?.title}”` : undefined}
          alsoPublishes={dirty}
          onCancel={() => setEditing(null)}
          onApply={applyEdit}
        />
      ) : null}

      {confirmRemove ? (
        <Confirm
          title="Remove this profile?"
          message={`“${draft.profiles.find((p) => p.slug === confirmRemove)?.title}” and its page are removed from the website straight away${dirty ? ', together with your other unsaved changes on this page' : ''}. You can bring it back from History.`}
          confirmLabel="Remove"
          onCancel={() => setConfirmRemove(null)}
          onConfirm={() => remove(confirmRemove)}
        />
      ) : null}

      <SaveBar dirty={dirty} saving={saving} onSave={commit} onDiscard={() => setDraft(saved)} />
    </>
  );
}
