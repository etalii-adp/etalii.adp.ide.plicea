/* How an icon of the icon set is drawn, and the ADP mark. */
import type { VNode } from 'preact';
import { ICONS } from './icons';
import { base } from './pages';

/* an icon by its name, with the classes that colour it; a name the set lacks shows as a file */
export const ico = (name: string, cls = ''): VNode => (
  <svg
    class={'i ' + cls}
    viewBox="0 0 16 16"
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: ICONS[name] || ICONS.file }}
  />
);

/* The ADP mark, flat, in two variants: dark lines on a light theme (common/img/adp-mark-light.svg) and light lines
   on a dark one (common/img/adp-mark-dark.svg). Both are drawn and base.css shows the one that fits the theme. */
const markSrc = (scheme: 'light' | 'dark'): string => base + 'common/img/adp-mark-' + scheme + '.svg';
export const Mark = ({ size }: { size: string }): VNode => (
  <>
    {(['light', 'dark'] as const).map(scheme => (
      <img
        class={'mark-' + scheme}
        src={markSrc(scheme)}
        width={size}
        height={size}
        alt="ADP"
        decoding="sync"
        draggable={false}
      />
    ))}
  </>
);
/* the mark as the icon of the browser tab, in the variant that fits the browser's own colour scheme */
export const MarkAsPageIcon = ({ scheme }: { scheme: 'light' | 'dark' }): VNode => (
  <link rel="icon" type="image/svg+xml" media={'(prefers-color-scheme: ' + scheme + ')'} href={markSrc(scheme)} />
);
