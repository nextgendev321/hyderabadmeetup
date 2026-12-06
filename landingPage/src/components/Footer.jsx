import { Link } from 'react-router-dom';
import { useContent } from '../content/ContentContext.jsx';
import { EXTERNAL } from '../lib/utils.js';
import Brand from './Brand.jsx';

export default function Footer() {
  const { site, areaBySlug, wa, tel } = useContent();
  return (
    <footer className="footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Brand />
          <p>{site.footerBlurb}</p>
        </div>
        <div>
          <h3>Explore</h3>
          {site.footerExplore.map((l) => (
            <Link key={l.to} to={l.to}>{l.label}</Link>
          ))}
        </div>
        <div>
          <h3>Popular areas</h3>
          {site.footerAreas.map((slug) =>
            areaBySlug[slug] ? (
              <Link key={slug} to={`/locations/${slug}`}>{areaBySlug[slug].name}</Link>
            ) : null,
          )}
        </div>
        <div>
          <h3>Get in touch</h3>
          <a href={tel}>{site.phoneDisplay}</a>
          <a href={wa()} {...EXTERNAL}>WhatsApp enquiry ↗</a>
          <p className="footer-note">{site.footerNote}</p>
        </div>
      </div>
      <div className="footer-bottom">
        <span>{site.copyright}</span>
        <span>{site.bottomNote}</span>
        <div>
          <Link to="/legal/terms">Terms</Link>
          <Link to="/legal/privacy">Privacy</Link>
          <Link to="/legal/disclaimer">Disclaimer</Link>
        </div>
      </div>
    </footer>
  );
}
