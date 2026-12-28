/* How a website bookmark is shared by a collaboration (spec 102): the text of its .url file, in blocks, as every text
   document is shared (src/core/storage/collaborate/text.ts), so that an address one participant enters is entered for
   all. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('content-bookmark-website', 'adp/content-bookmark-website@0.0.1', 'Website bookmark');
