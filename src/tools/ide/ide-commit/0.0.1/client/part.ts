/* What the Commit tool window adds to the page (etalii.adp spec 113, contracts/page-part.md): the Commit tool window
   with its changelists and shelf, and committing and rolling back as the title bar, its keys and the Explorer ask
   for them. It commits as git storage serves git, so a page given no part that serves git shows none of it. It
   reaches the page through what the Git tool window was handed (ide-git's public face). */
import type { PagePart } from '../../../../../core/client/common/tool/kit';
import { askCommit, renderCommit, rollbackSelected } from './render-commit';
import { rollback } from './commit';

export const part: PagePart = {
  uses: 'git',
  drawn: [{ window: 'commit', stores: ['Git', 'Solution'], draw: renderCommit }],
  commit: {
    commit: files => {
      askCommit(files);
    },
    rollback,
    rollbackSelected,
  },
};
