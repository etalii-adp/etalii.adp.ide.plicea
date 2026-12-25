/* How a glTF Model is shared by a collaboration (spec 102), as the scene library shares its format (library-scene,
   backend/sharing.ts). */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { gltfSharing } from '../../../../../libraries/library-scene/0.0.1/public';

export const form: Sharing = gltfSharing('gltf-model', 'adp/scene-gltf@0.0.1');
