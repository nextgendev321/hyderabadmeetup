import { Link } from 'react-router-dom';
import { useContent } from '../content/ContentContext.jsx';
import { EXTERNAL, FILL_STYLE, imgProps, pad2, useDocumentTitle } from '../lib/utils.js';
import { Arrow, ContactStrip, EventGrid, LocationGrid, SectionHeading, TitleEm } from '../components/Sections.jsx';

export default function Home() {
  const { home, events, areas, wa } = useContent();
  const { hero, intro, featured, experience, approach, secondary, categories, services, locations, faq } = home;
  useDocumentTitle(home.title);

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">{hero.eyebrow}</span>
          <h1>
            <TitleEm line1={hero.titleLine1} em={hero.titleEm} />
          </h1>
          <p>{hero.text}</p>
          <div className="hero-actions">
            <Link className="button button-gold" to="/events">
              {hero.primaryCta} <Arrow />
            </Link>
            <a className="quiet-link" href={wa()} {...EXTERNAL}>
              {hero.secondaryCta} <Arrow />
            </a>
          </div>
          <div className="hero-foot">
            {hero.stats.map((s, i) => (
              <span key={i}>
                <b>{s.value}</b> {s.label}
              </span>
            ))}
          </div>
        </div>
        <div className="hero-art">
          <div className="hero-photo">
            <img alt={hero.imageAlt} decoding="async" style={FILL_STYLE} {...imgProps(hero.image, '(max-width: 640px) 100vw, 50vw')} />
          </div>
          <div className="photo-caption">
            <span>{hero.captionSmall}</span>
            <b>{hero.captionBig}</b>
          </div>
          <div className="hero-stamp">
            {hero.stampLetter}
            <br />
            <small>{hero.stampSmall}</small>
          </div>
          <span className="hero-vertical">{hero.vertical}</span>
        </div>
      </section>

      <section className="intro section-pad">
        <span className="eyebrow">{intro.eyebrow}</span>
        <div className="intro-grid">
          <h2>
            <TitleEm line1={intro.titleLine1} em={intro.titleEm} />
          </h2>
          <div>
            {intro.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            <Link className="text-link" to="/about">
              {intro.linkLabel} <Arrow />
            </Link>
          </div>
        </div>
      </section>

      <section className="profiles-section section-pad">
        <div className="section-row">
          <SectionHeading eyebrow={featured.eyebrow} title={featured.title} text={featured.text} />
          <Link className="text-link desktop-only" to="/events">
            {featured.linkLabel} <Arrow />
          </Link>
        </div>
        <EventGrid events={events.slice(0, 6)} />
        <Link className="text-link mobile-only" to="/events">
          {featured.linkLabel} <Arrow />
        </Link>
      </section>

      <section className="experience section-pad">
        <div className="experience-image">
          <img alt={experience.imageAlt} loading="lazy" decoding="async" style={FILL_STYLE} {...imgProps(experience.image, '(max-width: 640px) 100vw, 45vw')} />
        </div>
        <div className="experience-copy">
          <span className="eyebrow">{experience.eyebrow}</span>
          <h2>
            <TitleEm line1={experience.titleLine1} em={experience.titleEm} />
          </h2>
          {experience.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <Link className="button button-outline" to="/locations">
            {experience.ctaLabel} <Arrow />
          </Link>
        </div>
      </section>

      <section className="approach section-pad">
        <SectionHeading eyebrow={approach.eyebrow} title={approach.title} text={approach.text} />
        <div className="approach-grid">
          {approach.items.map((it, i) => (
            <article key={i}>
              <span>{pad2(i + 1)}</span>
              <h3>{it.title}</h3>
              <p>{it.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="secondary-profiles section-pad">
        <div className="section-row">
          <SectionHeading eyebrow={secondary.eyebrow} title={secondary.title} text={secondary.text} />
          <Link className="text-link desktop-only" to="/events">
            {secondary.linkLabel} <Arrow />
          </Link>
        </div>
        <EventGrid events={events.slice(6, 16)} compact startIndex={7} />
      </section>

      <section className="category-section section-pad">
        <div className="category-intro">
          <span className="eyebrow">{categories.eyebrow}</span>
          <h2>
            <TitleEm line1={categories.titleLine1} em={categories.titleEm} />
          </h2>
          <p>{categories.text}</p>
          <Link className="text-link" to="/events">
            {categories.linkLabel} <Arrow />
          </Link>
        </div>
        <div className="category-list">
          {categories.items.map((c, i) => (
            <Link key={i} to="/events">
              <span>{pad2(i + 1)}</span>
              {c}
              <b>↗</b>
            </Link>
          ))}
        </div>
      </section>

      <section className="services section-pad">
        <SectionHeading eyebrow={services.eyebrow} title={services.title} text={services.text} />
        <div className="service-grid">
          {services.items.map((s) => (
            <div key={s.code}>
              <span>{s.code}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="locations-section section-pad">
        <div className="section-row">
          <SectionHeading eyebrow={locations.eyebrow} title={locations.title} text={locations.text} />
          <Link className="text-link desktop-only" to="/locations">
            {locations.linkLabel} <Arrow />
          </Link>
        </div>
        <LocationGrid areas={areas.slice(0, 6)} />
        <Link className="text-link mobile-only" to="/locations">
          {locations.linkLabel} <Arrow />
        </Link>
      </section>

      <section className="faq-section section-pad">
        <div>
          <span className="eyebrow">{faq.eyebrow}</span>
          <h2>
            <TitleEm line1={faq.titleLine1} em={faq.titleEm} />
          </h2>
          <p>{faq.text}</p>
          <Link className="text-link" to="/contact">
            {faq.linkLabel} <Arrow />
          </Link>
        </div>
        <div className="faq-list">
          {faq.items.map((f, i) => (
            <details key={i}>
              <summary>
                <span>{pad2(i + 1)}</span>
                {f.q}
                <b>+</b>
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <ContactStrip />
    </>
  );
}
