/* What the template mark.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { base } from './pages';

/* The ADP mark, flat, in two variants: dark lines on a light theme (common/img/adp-mark-light.svg) and light lines
   on a dark one (common/img/adp-mark-dark.svg). Both are drawn and base.css shows the one that fits the theme. */
export const markSrc = (scheme: 'light' | 'dark'): string => base + 'common/img/adp-mark-' + scheme + '.svg';
