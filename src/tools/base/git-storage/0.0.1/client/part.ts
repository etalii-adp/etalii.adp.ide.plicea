/* What git storage adds to the page (etalii.adp spec 113, contracts/page-part.md): that it serves git, which the Git
   and Commit tool windows of the IDE (ide-git, ide-commit) show. Without git storage the page shows no git. */
import type { PagePart } from '../../../../../core/client/common/tool/kit';

export const part: PagePart = { serves: 'git' };
