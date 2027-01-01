/* How a data pipeline is shared by a collaboration (etalii.adp spec 102): each step, each arrow and each note an object of its own. */
import { flowSharing } from '../../../../../base/library-designers/0.0.1/public';
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';

export const form: Sharing = flowSharing({ kind: 'data-pipeline', called: 'Data pipeline', file });
