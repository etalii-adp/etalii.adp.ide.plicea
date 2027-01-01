/* How a validation procedure is shared by a collaboration (etalii.adp spec 102): each row an object of its own. */
import { rowSharing } from '../../../../../base/library-designers/0.0.1/public';
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';

export const form: Sharing = rowSharing({ kind: 'quality-procedure', called: 'Validation procedure', file });
