/* What the Scene Story offers the agent a person set: the story in words, and the functions that change it, as the scene
   library makes them (library-scene, backend/story.ts; what each tells the agent is its backend/meta.ts). */
import { storyAgent } from '../../../../../libraries/library-scene/0.0.1/public';
import { form } from '../../disk/disk';

export const agent = storyAgent(form.text);
