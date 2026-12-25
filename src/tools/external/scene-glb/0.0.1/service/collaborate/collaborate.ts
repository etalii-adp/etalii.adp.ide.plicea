/* How a GLB Model is shared by a collaboration (spec 102), as the scene library shares its format (library-scene,
   backend/sharing.ts). */
import type { SharedForm } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { glbSharing } from '../../../../../libraries/library-scene/0.0.1/public';

export const form: SharedForm = glbSharing('glb-model', 'adp/scene-glb@0.0.1');
