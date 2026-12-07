import { Link, Navigate, useParams } from 'react-router-dom';
import { useContent } from '../content/ContentContext.jsx';
import { EXTERNAL, FILL_STYLE, imgProps, useDocumentTitle } from '../lib/utils.js';
import { Arrow, Breadcrumb, ContactStrip, EventGrid, PageHero, SectionHeading, TitleEm } from '../components/Sections.jsx';

export function EventsPage() {
  const { pages, events } = useContent();
  const p = pages.events;
  useDocumentTitle(p.title);
  return (
    <>
      <PageHero eyebrow={p.eyebrow} title={p.heading} text={p.text} crumbs={[{ label: 'Events' }]} />
      <section className="section-pad listing-section">
        <SectionHeading eyebrow={`${events.length} ${p.listEyebrow}`} title={p.listHeading} text={p.listText} />
        <EventGrid events={events} />
      </section>
    </>
  );
}

export function EventDetailPage() {
  const { slug } = useParams();
  const { events, areaBySlug, pages, site, wa } = useContent();
  const event = events.find((e) => e.urlSlug === slug);
  const p = pages.eventDetail;
  useDocumentTitle(event ? `${event.title} in ${site.city} | ${site.name}` : null);
  if (!event) {
    // Old address (the profile's id, used before URLs followed the name) → its current address.
    const moved = events.find((e) => e.slug === slug);
    return <Navigate to={moved ? moved.href : '/profiles'} replace />;
  }

  const areaName = areaBySlug[event.area]?.name ?? event.area;
  const related = events.filter((e) => e.slug !== event.slug).slice(0, 3);
  const notes = event.details?.length
    ? event.details
    : [
        `${event.title}’s ${areaName} listing is framed around ${event.style}. The page keeps its focus on the details actually published: the date, the area, the entry and the category attached to this event. That gives visitors a clear starting point without guessing more than the listing says.`,
        `The presentation is intentionally measured. Read the description at your own pace, note that ${areaName} is the area shown, and use the RSVP channel to ask for any current information you need. Timings, passes and arrangements should be confirmed directly before plans are made.`,
        'This page reflects the event information currently published in the directory. Ask the team to clarify any point that matters and confirm arrangements before deciding how to proceed.',
      ];

  return (
    <>
      <section className="detail-hero">
        <div className="detail-portrait">
          <img alt={event.imageAlt || `${event.title}, ${event.category.toLowerCase()} in ${areaName}, ${site.city}`} decoding="async" style={FILL_STYLE} {...imgProps(event.image, '(max-width: 640px) 100vw, 45vw')} />
        </div>
        <div className="detail-copy">
          <Breadcrumb crumbs={[{ label: 'Profiles', to: '/profiles' }, { label: event.title }]} />
          <span className="eyebrow">
            {event.category.toUpperCase()} / {areaName.toUpperCase()}, {site.city.toUpperCase()}
          </span>
          <h1>
            {event.title} <em>{p.headingEm ?? `${areaName}, ${site.city}`}</em>
          </h1>
          <p>
            {event.title} is presented as {event.style}. This event lists {areaName}, {site.city}. Contact the team to confirm current details and availability.
          </p>
          <div className="detail-tags">
            <span>{event.date}</span>
            <span>{areaName}</span>
            <span>{site.city}</span>
            {event.entry ? <span>{event.entry}</span> : null}
          </div>
          <a className="button button-gold" href={wa(`Hello, I'd like to enquire about ${event.title} on ${site.name}.`)} {...EXTERNAL}>
            {p.ctaLabel} <Arrow />
          </a>
          <small>{p.small}</small>
        </div>
      </section>

      <section className="section-pad detail-notes">
        <span className="eyebrow">{p.notesEyebrow}</span>
        <h2>
          <TitleEm line1={p.notesLine1} em={p.notesEm} />
        </h2>
        {notes.map((n, i) => (
          <p key={i}>{n}</p>
        ))}
        <Link className="text-link" to={`/locations/${event.area}`}>
          Explore {areaName} <Arrow />
        </Link>
      </section>

      <section className="section-pad related-section">
        <div className="section-row">
          <div>
            <span className="eyebrow">{p.relatedEyebrow}</span>
            <h2>{p.relatedHeading}</h2>
          </div>
          <Link className="text-link" to="/profiles">
            {p.relatedLink} <Arrow />
          </Link>
        </div>
        <EventGrid events={related} />
      </section>

      <ContactStrip />
    </>
  );
}
