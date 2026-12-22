/* What the page knows of a Rust solution before it opens: the ways it shows in and the small picture of its cards. Its text
   is the code editor's; its members, what its crates share and its dependencies are the designer's (opened.tsx), which is loaded, with the
   reader of Cargo.toml files, the first time a solution is opened. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
