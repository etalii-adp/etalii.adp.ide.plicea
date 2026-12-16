/* What the page knows of a score before it opens: the ways it shows in. Its text is the code editor's, with LilyPond's
   words marked (language.ts); the pages of sheet music come with the engraver. */
import type { Tool } from '../../../../core/client/common/tool/kit';
import { code } from '../../../base/library-designers/client/public';

export const view: Tool = code();

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
