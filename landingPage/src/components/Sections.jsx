import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { useContent } from '../content/ContentContext.jsx';
import { EXTERNAL, FILL_STYLE, imgProps, pad2 } from '../lib/utils.js';

/** "Title<br><em>emphasis</em>" helper used by most section headings. */
export function TitleEm({ line1, em, lines }) {
  const all = lines ?? [line1];
  return (
    <>
      {all.map((l, i) => (
        <Fragment key={i}>
          {l}
          <br />
        </Fragment>
      ))}
      <em>{em}</em>
    </>
  );
}

export function Arrow() {
  return <span>↗</span>;
}

export function SectionHeading({ eyebrow, title, text }) {
  return (
    <div className="section-heading ">
      <span className="eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      {text ? <p>{text}</p> : null}
    </div>
  );
}

export function EventCard({ event, index }) {
  const { areaBySlug, site } = useContent();
  const area = areaBySlug[event.area];
  const areaName = area?.name ?? event.area;
  const href = `/events/${event.slug}`;
  return (
    <article className="profile-card">
      <Link className="profile-image" aria-label={`View ${event.title} event`} to={href}>
        <img
          alt={event.imageAlt || `${event.title}, ${event.category.toLowerCase()} in ${areaName}, ${site.city}`}
          loading="lazy"
          decoding="async"
          style={FILL_STYLE}
          {...imgProps(event.image, '(max-width: 640px) 50vw, (max-width: 1000px) 33vw, 420px')}
        />
        <span className="image-index">{pad2(index)}</span>
        {event.tag ? <span className="image-tag">{event.tag}</span> : null}
      </Link>
      <div className="profile-info">
        <div className="profile-meta">
          <span>{event.category}</span>
          <span>{event.date}</span>
        </div>
        <h3>
          <Link to={href}>{event.title}</Link>
        </h3>
        <p>
          {areaName} / {site.city}
        </p>
        <Link className="text-link" to={href}>
          View event <Arrow />
        </Link>
      </div>
    </article>
  );
}

export function EventGrid({ events, compact = false, startIndex = 1 }) {
  return (
    <div className={compact ? 'profile-grid compact-grid' : 'profile-grid'}>
      {events.map((e, i) => (
        <EventCard key={e.slug} event={e} index={startIndex + i} />
      ))}
    </div>
  );
}

export function LocationGrid({ areas, list = false }) {
  const { site } = useContent();
  const city = site.city.toUpperCase();
  return (
    <div className={list ? 'location-grid location-list' : 'location-grid'}>
      {areas.map((a, i) => (
        <Link key={a.slug} to={`/locations/${a.slug}`}>
          <span>
            {pad2(i + 1)} / {city}
          </span>
          <h3>{a.name}</h3>
          <p>{a.short}</p>
          <b aria-hidden={list ? 'true' : undefined}>↗</b>
        </Link>
      ))}
    </div>
  );
}

export function ContactStrip() {
  const { site, wa, tel } = useContent();
  const c = site.contactStrip;
  return (
    <div className="section-pad contact-pad">
      <div className="contact-strip">
        <div>
          <span className="eyebrow">{c.eyebrow}</span>
          <h2>
            {c.line1}
            <br />
            {c.line2}
          </h2>
          <p>{c.text}</p>
        </div>
        <div className="contact-actions">
          <a className="button button-light" href={wa(site.whatsappTeamText)} {...EXTERNAL}>
            {c.whatsappLabel} <Arrow />
          </a>
          <a className="button button-outline" href={tel}>
            Call {site.phoneDisplay}
          </a>
        </div>
        <span className="contact-orb" aria-hidden="true">{site.orb}</span>
      </div>
    </div>
  );
}

/** crumbs: [{label, to?}] — the last one is the current page. */
export function Breadcrumb({ crumbs }) {
  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      <ol>
        <li>
          <Link to="/">Home</Link>
        </li>
        {crumbs.map((c, i) =>
          i === crumbs.length - 1 ? (
            <li key={i} aria-current="page">
              <span>{c.label}</span>
            </li>
          ) : (
            <li key={i}>
              <Link to={c.to}>{c.label}</Link>
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

export function PageHero({ eyebrow, title, text, crumbs, className = 'page-hero', children }) {
  return (
    <section className={className}>
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{text}</p>
      <Breadcrumb crumbs={crumbs} />
      {children}
    </section>
  );
}
