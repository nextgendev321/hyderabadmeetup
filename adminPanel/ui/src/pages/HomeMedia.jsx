import { SITE_URL } from '../api.js';
import { useDraft, useToast } from '../state.jsx';
import { ErrorList, ImageField, PageHeader, SaveBar, TextArea, TextInput } from '../components/kit.jsx';

function Card({ title, note, children }) {
  return (
    <section className="card">
      <header className="card-head">
        <h2>{title}</h2>
        {note ? <p>{note}</p> : null}
      </header>
      <div className="card-body">{children}</div>
    </section>
  );
}

export default function HomeMediaPage() {
  const home = useDraft('home');
  const pages = useDraft('pages');
  const toast = useToast();

  if (!home.draft || !pages.draft) return null;
  const h = home.draft;
  const about = pages.draft.about;

  const setHome = (path) => (v) =>
    home.setDraft((d) => {
      const next = structuredClone(d);
      let o = next;
      for (const k of path.slice(0, -1)) o = o[k];
      o[path[path.length - 1]] = v;
      return next;
    });
  const setAbout = (k) => (v) => pages.setDraft((d) => ({ ...d, about: { ...d.about, [k]: v } }));

  const dirty = home.dirty || pages.dirty;
  const saving = home.saving || pages.saving;
  const save = async () => {
    let ok = true;
    if (home.dirty) ok = await home.commit({ quiet: true });
    if (ok && pages.dirty) ok = await pages.commit({ quiet: true });
    if (ok) toast('Saved — the website now shows your changes.');
  };

  return (
    <>
      <PageHeader
        title="Home page & images"
        intro="The large photos and headline text on the home page, plus the About page photo."
        actions={<a className="btn btn-default" href={SITE_URL} target="_blank" rel="noreferrer">View home page ↗</a>}
      />
      <ErrorList errors={[...home.errors, ...pages.errors]} />

      <Card title="Hero (top of the home page)" note="The first thing visitors see.">
        <div className="editor-grid">
          <div className="editor-media">
            <ImageField label="Hero photo" value={h.hero.image} onChange={setHome(['hero', 'image'])} aspect="0.95" />
            <TextInput label="Photo description" value={h.hero.imageAlt} onChange={setHome(['hero', 'imageAlt'])} maxLength={200} />
          </div>
          <div className="editor-fields">
            <TextInput label="Small heading above the title" value={h.hero.eyebrow} onChange={setHome(['hero', 'eyebrow'])} maxLength={80} wide />
            <TextInput label="Title — first line" value={h.hero.titleLine1} onChange={setHome(['hero', 'titleLine1'])} maxLength={40} />
            <TextInput label="Title — gold italic line" value={h.hero.titleEm} onChange={setHome(['hero', 'titleEm'])} maxLength={40} />
            <TextArea label="Introduction" value={h.hero.text} onChange={setHome(['hero', 'text'])} rows={3} maxLength={400} />
            <TextInput label="Main button" value={h.hero.primaryCta} onChange={setHome(['hero', 'primaryCta'])} maxLength={40} />
            <TextInput label="WhatsApp link text" value={h.hero.secondaryCta} onChange={setHome(['hero', 'secondaryCta'])} maxLength={40} />
            {h.hero.stats.map((s, i) => (
              <div key={i} className="pair field-wide">
                <TextInput label={`Highlight ${i + 1} — number`} value={s.value} onChange={setHome(['hero', 'stats', i, 'value'])} maxLength={6} />
                <TextInput label="Label" value={s.label} onChange={setHome(['hero', 'stats', i, 'label'])} maxLength={40} />
              </div>
            ))}
            <TextInput label="Photo caption — small" value={h.hero.captionSmall} onChange={setHome(['hero', 'captionSmall'])} maxLength={40} />
            <TextInput label="Photo caption — large" value={h.hero.captionBig} onChange={setHome(['hero', 'captionBig'])} maxLength={40} />
          </div>
        </div>
      </Card>

      <Card title="“Profiles and local guides” section" note="The large photo beside the text, halfway down the home page.">
        <div className="editor-grid">
          <div className="editor-media">
            <ImageField label="Section photo" value={h.experience.image} onChange={setHome(['experience', 'image'])} aspect="1.1" />
            <TextInput label="Photo description" value={h.experience.imageAlt} onChange={setHome(['experience', 'imageAlt'])} maxLength={200} />
          </div>
          <div className="editor-fields">
            <TextInput label="Small heading" value={h.experience.eyebrow} onChange={setHome(['experience', 'eyebrow'])} maxLength={80} wide />
            <TextInput label="Title — first line" value={h.experience.titleLine1} onChange={setHome(['experience', 'titleLine1'])} maxLength={60} />
            <TextInput label="Title — gold italic line" value={h.experience.titleEm} onChange={setHome(['experience', 'titleEm'])} maxLength={60} />
            {h.experience.paragraphs.map((p, i) => (
              <TextArea key={i} label={`Paragraph ${i + 1}`} value={p} onChange={setHome(['experience', 'paragraphs', i])} rows={3} maxLength={500} />
            ))}
            <TextInput label="Button" value={h.experience.ctaLabel} onChange={setHome(['experience', 'ctaLabel'])} maxLength={40} />
          </div>
        </div>
      </Card>

      <Card title="About page photo">
        <div className="editor-grid">
          <div className="editor-media">
            <ImageField label="About photo" value={about.image} onChange={setAbout('image')} aspect="1.05" />
          </div>
          <div className="editor-fields">
            <TextInput label="Photo description" value={about.imageAlt} onChange={setAbout('imageAlt')} maxLength={200} wide />
          </div>
        </div>
      </Card>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={save}
        onDiscard={() => {
          home.discard();
          pages.discard();
        }}
      />
    </>
  );
}
