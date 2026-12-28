/* How a score is shared by a collaboration (spec 102): as every text document is shared
   (src/core/storage/collaborate/text.ts), so that what one person changes reaches the others as the splice of that
   text it is. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.textForm('arts-music-engraving', 'adp/arts-music-engraving@0.0.1', 'Score');
