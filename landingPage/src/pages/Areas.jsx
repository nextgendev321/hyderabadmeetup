import { Link, Navigate, useParams } from 'react-router-dom';
import { useContent } from '../content/ContentContext.jsx';
import { useDocumentTitle } from '../lib/utils.js';
import { Arrow, ContactStrip, EventGrid, LocationGrid, PageHero, SectionHeading, TitleEm } from '../components/Sections.jsx';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

const listJoin = (items) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

export function AreasPage() {
  const { pages, areas, site } = useContent();
  const p = pages.areas;
  const n = areas.length;
  useDocumentTitle(p.title);
  return (
    <>
      <PageHero
        eyebrow={`${n} ${site.city.toUpperCase()} AREA GUIDES`}
        title={p.heading}
        text={p.text}
        crumbs={[{ label: 'Locations' }]}
      />
      <section className="section-pad">
        <SectionHeading eyebrow={`${n} NEIGHBORHOOD GUIDES`} title={p.listHeading} text={p.listText} />
        <LocationGrid areas={areas} list />
      </section>
    </>
  );
}

export function AreaDetailPage() {
  const { slug } = useParams();
  const { areaBySlug, events, site } = useContent();
  const area = areaBySlug[slug];
  useDocumentTitle(area ? `Events in ${area.name}, ${site.city} | ${site.name}` : null);
  if (!area) return <Navigate to="/locations" replace />;

  const CITY = site.city.toUpperCase();
  const local = events.filter((e) => e.area === area.slug);
  const nearby = (area.nearby ?? []).map((s) => areaBySlug[s]).filter(Boolean);
  const count = WORDS[local.length] ?? String(local.length);

  return (
    <>
      <PageHero
        eyebrow={`${CITY} AREA GUIDE / ${area.name.toUpperCase()}`}
        title={`Events and Meetups in ${area.name}`}
        text={`Explore ${site.city} event information and local guides for ${area.name}: ${area.short.charAt(0).toLowerCase()}${area.short.slice(1)}. Check the area listed on each event and confirm current details directly.`}
        crumbs={[{ label: 'Locations', to: '/locations' }, { label: area.name }]}
      />
      <section className="section-pad">
        <div className="location-story">
          <div>
            <span className="eyebrow">A LOCAL PERSPECTIVE</span>
            <h2>
              <TitleEm line1={area.short} em="and a little more." />
            </h2>
          </div>
          <div>
            <p>
              Use this guide to browse events associated with {area.name} and plan around the neighbourhood. Review each event individually, then confirm the venue and schedule directly.
            </p>
            <p>{area.story}</p>
            {local.length ? (
              <p>
                {count} {local.length === 1 ? 'event lists' : 'events list'} {area.name}: {listJoin(local.map((e) => e.title))}. Their pages each have their own published description. Browse those entries individually, and contact the team to confirm the current event details and passes.
              </p>
            ) : null}
            <p>
              Event pages list the area shared by each organiser. Timings and arrangements can change, so contact the team to confirm current information before making plans.
            </p>
            <Link className="text-link" to="/locations">
              Explore all {site.city} neighborhood guides <Arrow />
            </Link>
          </div>
        </div>
      </section>

      <section className="section-pad related-section">
        <div className="section-row">
          <div>
            <span className="eyebrow">EVENTS NEAR {area.name.toUpperCase()}</span>
            <h2>Browse nearby events</h2>
          </div>
          <Link className="text-link" to="/profiles">
            Full event directory <Arrow />
          </Link>
        </div>
        {local.length ? (
          <EventGrid events={local} />
        ) : (
          <p className="location-empty">
            No events currently list {area.name}. New listings are added regularly — browse the full directory for plans nearby, or ask the team what is coming up.
          </p>
        )}
      </section>

      {nearby.length ? (
        <section className="section-pad nearby-section">
          <span className="eyebrow">AROUND {area.name.toUpperCase()}</span>
          <h2>Nearby {site.city} guides</h2>
          <div className="nearby-links">
            {nearby.map((a) => (
              <Link key={a.slug} to={`/locations/${a.slug}`}>
                <span>{a.short}</span>
                <b>{a.name} ↗</b>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <ContactStrip />
    </>
  );
}
