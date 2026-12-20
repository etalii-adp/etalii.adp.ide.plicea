/* The ADP mark: the page's own, not an icon of the icon set (src/tools/ide/ide-symbols/0.0.1/), because it reads where the
   page is served from (pages.ts) and the frame draws it before any tool is loaded. */
import type { VNode } from 'preact';
import { markSrc } from './mark';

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
