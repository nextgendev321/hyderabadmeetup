import { Link } from 'react-router-dom';
import { useContent } from '../content/ContentContext.jsx';

export default function Brand({ withLabel = false }) {
  const { site } = useContent();
  return (
    <Link className="brand" to="/" aria-label={withLabel ? `${site.name} home` : undefined}>
      <span className="brand-mark">{site.mark}</span>
      <span>
        {site.brandFirst} <i>{site.brandSecond}</i>
        <small>{site.tagline}</small>
      </span>
    </Link>
  );
}
