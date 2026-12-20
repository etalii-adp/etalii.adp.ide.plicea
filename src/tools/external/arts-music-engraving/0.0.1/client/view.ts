/* What the page knows of a score before it opens: the ways it shows in. Its text is the code editor's, with LilyPond's
   words marked (language.ts); its pages of sheet music are the designer's (opened.ts), which is loaded, with the
   engraver and VexFlow, the first time a score is drawn. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;
