/* How a Scene Story is shared by a collaboration (spec 102), as the scene library shares it (library-scene,
   backend/story.ts): each shot, interaction and effect an object of its own. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { storySharing } from '../../../../../libraries/library-scene/0.0.1/public';
import { form as disk } from '../../disk/disk';

export const form: Sharing = storySharing('scene-story', 'adp/scene-story@0.0.1', disk.text);
