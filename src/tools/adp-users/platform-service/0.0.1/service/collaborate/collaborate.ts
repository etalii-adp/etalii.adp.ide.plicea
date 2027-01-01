/* How a platform service is shared by a collaboration (etalii.adp spec 102): each section and each setting an object of its own. */
import { formSharing } from '../../../../../base/library-designers/0.0.1/public';
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';

export const form: Sharing = formSharing({ kind: 'platform-service', called: 'Platform service', file });
