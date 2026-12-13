/* The ADP mark: the page's own, not an icon of the icon set (src/tools/ide/ide-symbols/), because it reads where the
   page is served from (pages.ts) and the frame draws it before any tool is loaded. */
import type { VNode } from 'preact';
import { base } from './pages';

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
