import { useEffect } from 'react';

export const pad2 = (n) => String(n).padStart(2, '0');

export const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' };

/** Matches next/image `fill` output used by the reference markup. */
export const FILL_STYLE = {
  position: 'absolute',
  height: '100%',
  width: '100%',
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
  color: 'transparent',
};

const WIDTHS = [640, 1080, 1600, 2400];

/**
 * Responsive <img> props. For Unsplash URLs we build a srcset by swapping the
 * `w` param (mirrors next/image in the reference); any other URL (e.g. admin
 * uploads) is passed through untouched.
 */
export function imgProps(src, sizes) {
  if (!src) return {};
  try {
    const u = new URL(src);
    if (u.hostname === 'images.unsplash.com') {
      const at = (w) => {
        u.searchParams.set('w', String(w));
        return u.toString();
      };
      const srcSet = WIDTHS.map((w) => `${at(w)} ${w}w`).join(', ');
      return { src: at(1600), srcSet, sizes };
    }
  } catch {
    /* relative URL — fall through */
  }
  return { src, sizes };
}

export function useDocumentTitle(title) {
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
}
