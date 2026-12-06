import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useContent } from '../content/ContentContext.jsx';
import { EXTERNAL } from '../lib/utils.js';
import Brand from './Brand.jsx';

export default function Header() {
  const { site, wa } = useContent();
  const menuRef = useRef(null);
  const { pathname } = useLocation();

  // Close the mobile menu after navigating.
  useEffect(() => {
    if (menuRef.current) menuRef.current.open = false;
  }, [pathname]);

  return (
    <header className="site-header">
      <div className="nav-wrap">
        <Brand withLabel />
        <nav className="main-nav" aria-label="Main navigation">
          {site.nav.map((item) => (
            <Link key={item.to} to={item.to}>{item.label}</Link>
          ))}
        </nav>
        <a className="nav-contact" href={wa()} {...EXTERNAL}>
          {site.enquireLabel} <span>↗</span>
        </a>
        <details className="mobile-menu" ref={menuRef}>
          <summary aria-label="Open navigation">☰</summary>
          <div>
            {site.nav.map((item) => (
              <Link key={item.to} to={item.to}>{item.label}</Link>
            ))}
          </div>
        </details>
      </div>
    </header>
  );
}
