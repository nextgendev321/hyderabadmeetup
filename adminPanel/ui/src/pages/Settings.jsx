import { useContent, useDraft } from '../state.jsx';
import { ErrorList, PageHeader, SaveBar, TextArea, TextInput, Toggle } from '../components/kit.jsx';

export default function SettingsPage() {
  const { data } = useContent();
  const { draft: s, setDraft, dirty, saving, errors, commit, discard } = useDraft('site');
  if (!s) return null;
  const set = (k) => (v) => setDraft((d) => ({ ...d, [k]: v }));
  const setGate = (k) => (v) => setDraft((d) => ({ ...d, ageGate: { ...d.ageGate, [k]: v } }));
  const toggleFooterArea = (slug) =>
    setDraft((d) => ({
      ...d,
      footerAreas: d.footerAreas.includes(slug) ? d.footerAreas.filter((x) => x !== slug) : [...d.footerAreas, slug].slice(0, 10),
    }));

  return (
    <>
      <PageHeader title="Site settings" intro="Brand, contact details and the age notice. These appear on every page." />
      <ErrorList errors={errors} />

      <section className="card">
        <header className="card-head"><h2>Brand</h2></header>
        <div className="card-body form-grid">
          <TextInput label="Site name" value={s.name} onChange={set('name')} maxLength={60} hint="Used in page titles and messages." />
          <TextInput label="City" value={s.city} onChange={set('city')} maxLength={40} />
          <TextInput label="Logo — first word" value={s.brandFirst} onChange={(v) => set('brandFirst')(v.toUpperCase())} maxLength={30} />
          <TextInput label="Logo — gold word" value={s.brandSecond} onChange={(v) => set('brandSecond')(v.toUpperCase())} maxLength={30} />
          <TextInput label="Logo initials (red square)" value={s.mark} onChange={(v) => setDraft((d) => ({ ...d, mark: v.toUpperCase(), orb: v.toUpperCase() }))} maxLength={4} />
          <TextInput label="Tagline" value={s.tagline} onChange={(v) => set('tagline')(v.toUpperCase())} maxLength={60} />
          <TextArea label="Footer description" value={s.footerBlurb} onChange={set('footerBlurb')} rows={2} maxLength={300} />
          <TextInput label="Copyright line" value={s.copyright} onChange={set('copyright')} maxLength={100} />
          <TextInput label="Footer notice" value={s.bottomNote} onChange={set('bottomNote')} maxLength={200} />
        </div>
      </section>

      <section className="card">
        <header className="card-head"><h2>Contact</h2><p>Used by every Call, WhatsApp and Enquire button.</p></header>
        <div className="card-body form-grid">
          <TextInput label="Phone (as displayed)" value={s.phoneDisplay} onChange={set('phoneDisplay')} maxLength={30} placeholder="+91 98765 43210" />
          <TextInput label="Phone (for dialling)" value={s.phoneHref} onChange={(v) => set('phoneHref')(v.replace(/[^\d+]/g, ''))} maxLength={16} hint="Digits with country code, e.g. +919876543210" />
          <TextInput label="WhatsApp number" value={s.whatsappNumber} onChange={(v) => set('whatsappNumber')(v.replace(/\D/g, ''))} maxLength={15} hint="Digits only, with country code, e.g. 919876543210" />
          <TextInput label="Footer contact note" value={s.footerNote} onChange={set('footerNote')} maxLength={200} />
          <TextArea label="WhatsApp greeting (Enquire buttons)" value={s.whatsappGreeting} onChange={set('whatsappGreeting')} rows={2} maxLength={300} />
          <TextArea label="WhatsApp message (“WhatsApp the team” buttons)" value={s.whatsappTeamText} onChange={set('whatsappTeamText')} rows={2} maxLength={300} />
        </div>
      </section>

      <section className="card">
        <header className="card-head"><h2>Footer “Popular areas”</h2></header>
        <div className="card-body">
          <div className="chips">
            {data.areas.map((a) => (
              <button key={a.slug} type="button" className={`chip${s.footerAreas.includes(a.slug) ? ' is-on' : ''}`} aria-pressed={s.footerAreas.includes(a.slug)} onClick={() => toggleFooterArea(a.slug)}>
                {a.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card">
        <header className="card-head"><h2>Age notice</h2><p>The “Are you 18 or older?” window shown on a visitor’s first page view.</p></header>
        <div className="card-body form-grid">
          <div className="field-wide">
            <Toggle label="Show the age notice" checked={s.ageGate.enabled} onChange={setGate('enabled')} hint="Visitors confirm once per browser session." />
          </div>
          <TextInput label="Title — first line" value={s.ageGate.titleLine1} onChange={setGate('titleLine1')} maxLength={60} />
          <TextInput label="Title — gold italic line" value={s.ageGate.titleEm} onChange={setGate('titleEm')} maxLength={60} />
          <TextArea label="Message" value={s.ageGate.text} onChange={setGate('text')} rows={2} maxLength={400} />
          <TextInput label="Accept button" value={s.ageGate.acceptLabel} onChange={setGate('acceptLabel')} maxLength={60} />
          <TextInput label="Decline link" value={s.ageGate.declineLabel} onChange={setGate('declineLabel')} maxLength={60} />
        </div>
      </section>

      <SaveBar dirty={dirty} saving={saving} onSave={() => commit()} onDiscard={discard} />
    </>
  );
}
