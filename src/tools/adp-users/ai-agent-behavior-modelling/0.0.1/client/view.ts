/* What the page knows of Agent Behavior Modelling before it opens: the ways it shows in and the small picture of its
   cards. The diagram itself (opened.ts) is loaded the first time a behavior model is drawn. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
