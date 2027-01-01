/* How a release pipeline is shared by a collaboration (etalii.adp spec 102): each step, each arrow and each note an object of its own. */
import { flowSharing } from '../../../../../base/library-designers/0.0.1/public';
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';

export const form: Sharing = flowSharing({ kind: 'deployment-release', called: 'Release pipeline', file });
