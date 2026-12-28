/* How a binary USD scene is shared by a collaboration (spec 102), as the scene library shares its format
   (library-scene, backend/packed.ts). */
import type { SharedForm } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { packedSharing } from '../../../../../libraries/library-scene/0.0.1/public';

export const form: SharedForm = packedSharing('scene-usd-binary', 'adp/scene-usd-binary@0.0.1');
