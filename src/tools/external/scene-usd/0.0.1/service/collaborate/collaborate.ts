/* How a USD Scene is shared by a collaboration (spec 102), as the scene library shares its format (library-scene,
   backend/sharing.ts). */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { usdSharing } from '../../../../../libraries/library-scene/0.0.1/public';

export const form: Sharing = usdSharing('usd-scene', 'adp/scene-usd@0.0.1');
