import { Fragment } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useContent } from "../content/ContentContext.jsx";
import {
  EXTERNAL,
  FILL_STYLE,
  imgProps,
  pad2,
  useDocumentTitle,
} from "../lib/utils.js";
import {
  Arrow,
  ContactStrip,
  PageHero,
  SectionHeading,
  TitleEm,
} from "../components/Sections.jsx";

export function ServicesPage() {
  const { pages } = useContent();
  const p = pages.services;
  useDocumentTitle(p.title);
  return (
    <>
      <PageHero
        eyebrow={p.eyebrow}
        title={p.heading}
        text={p.text}
        crumbs={[{ label: "Services" }]}
      />
      <section className="section-pad services-page">
        <span className="eyebrow">{p.gridEyebrow}</span>
        <h2>
          <TitleEm line1={p.gridLine1} em={p.gridEm} />
        </h2>
        <div className="service-grid">
          {p.items.map((it, i) => (
            <article key={i}>
              <span>{pad2(i + 1)}</span>
              <h3>{it.title}</h3>
              <p>{it.text}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="section-pad service-next">
        <div>
          <span className="eyebrow">{p.nextEyebrow}</span>
          <h2>{p.nextHeading}</h2>
          <p>{p.nextText}</p>
        </div>
        <div className="service-next-actions">
          <Link className="button button-gold" to="/profiles">
            {p.nextPrimary} <Arrow />
          </Link>
          <Link className="text-link" to="/pricing">
            {p.nextPricing} <Arrow />
          </Link>
          <Link className="text-link" to="/locations">
            {p.nextAreas} <Arrow />
          </Link>
        </div>
      </section>
      <ContactStrip />
    </>
  );
}

export function AboutPage() {
  const { pages } = useContent();
  const p = pages.about;
  useDocumentTitle(p.title);
  return (
    <>
      <PageHero
        eyebrow={p.eyebrow}
        title={p.heading}
        text={p.text}
        crumbs={[{ label: "About" }]}
      />
      <section className="section-pad about-story">
        <div className="about-image">
          <img
            alt={p.imageAlt}
            loading="lazy"
            decoding="async"
            style={FILL_STYLE}
            {...imgProps(p.image, "(max-width: 640px) 100vw, 45vw")}
          />
        </div>
        <div>
          <span className="eyebrow">{p.storyEyebrow}</span>
          <h2>
            <TitleEm lines={p.storyLines} em={p.storyEm} />
          </h2>
          {p.paragraphs.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      </section>
      <section className="section-pad approach">
        <SectionHeading
          eyebrow={p.principlesEyebrow}
          title={p.principlesHeading}
        />
        <div className="approach-grid">
          {p.principles.map((it, i) => (
            <article key={i}>
              <span>{pad2(i + 1)}</span>
              <h3>{it.title}</h3>
              <p>{it.text}</p>
            </article>
          ))}
        </div>
      </section>
      <ContactStrip />
    </>
  );
}

export function PricingPage() {
  const { pages, site, wa } = useContent();
  const p = pages.pricing;
  useDocumentTitle(p.title);
  return (
    <>
      <PageHero
        eyebrow={p.eyebrow}
        title={p.heading}
        text={p.text}
        crumbs={[{ label: "Pricing" }]}
      />
      <section className="section-pad pricing-section">
        <SectionHeading
          eyebrow={p.gridEyebrow}
          title={p.gridHeading}
          text={p.gridText}
        />
        <div className="pricing-grid">
          {p.tiers.map((t, i) => (
            <article key={i}>
              <span className="eyebrow">{t.label}</span>
              <h3>{t.name}</h3>
              <div className="price">
                {t.price}
                <small>{t.unit}</small>
              </div>
              <p>{t.text}</p>
              <a
                className="text-link"
                href={wa(
                  `Hello, I would like to ask about the ${t.name} listing option on ${site.name}.`,
                )}
                {...EXTERNAL}
              >
                Ask about this option <Arrow />
              </a>
            </article>
          ))}
        </div>
        <div className="pricing-note">
          <span>{p.noteLabel}</span>
          <p>
            {p.noteText} <Link to="/services">{p.noteLink}</Link>
          </p>
        </div>
      </section>
      <ContactStrip />
    </>
  );
}

export function ContactPage() {
  const { pages, site, wa, tel } = useContent();
  const p = pages.contact;
  useDocumentTitle(p.title);
  return (
    <>
      <PageHero
        eyebrow={p.eyebrow}
        title={p.heading}
        text={p.text}
        crumbs={[{ label: "Contact" }]}
      />
      <section className="section-pad contact-detail">
        <div>
          <span className="eyebrow">{p.sideEyebrow}</span>
          <h2>{p.sideHeading}</h2>
          <p>{p.sideText}</p>
        </div>
        <div className="contact-options">
          <a href={wa()} {...EXTERNAL}>
            <span>01 / MESSAGE</span>
            <b>WhatsApp ↗</b>
          </a>
          <a href={tel}>
            <span>02 / CALL</span>
            <b>{site.phoneDisplay} ↗</b>
          </a>
        </div>
      </section>
      <ContactStrip />
    </>
  );
}

export function LegalPage() {
  const { slug } = useParams();
  const { pages, site } = useContent();
  const doc = pages.legal[slug];
  useDocumentTitle(doc ? `${doc.title} | ${site.name}` : null);
  if (!doc) return <Navigate to="/" replace />;
  return (
    <PageHero
      className="page-hero legal-page"
      eyebrow={`${site.name.toUpperCase()} / INFORMATION`}
      title={doc.title}
      text={doc.intro}
      crumbs={[{ label: doc.title }]}
    >
      <div className="legal-copy">
        {doc.sections.map((s, i) => (
          <Fragment key={i}>
            <h2>{s.h}</h2>
            <p>{s.p}</p>
          </Fragment>
        ))}
      </div>
    </PageHero>
  );
}

export function NotFoundPage() {
  const { site } = useContent();
  useDocumentTitle(`Page not found | ${site.name}`);
  return (
    <PageHero
      className="page-hero legal-page"
      eyebrow="404 / PAGE NOT FOUND"
      title="This page has moved on."
      text={`The page you were looking for isn’t here. Head back to the directory to find something on in ${site.city}.`}
      crumbs={[{ label: "Not found" }]}
    >
      <div className="legal-copy">
        <Link className="button button-gold" to="/profiles">
          Browse {site.city} events <Arrow />
        </Link>
      </div>
    </PageHero>
  );
}
