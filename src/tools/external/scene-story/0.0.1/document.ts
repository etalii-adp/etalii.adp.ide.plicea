/* What the file of a Scene Story holds: the story as the scene library knows it (library-scene, story/document.ts), and
   what a story holds that nothing was said of yet. */
import type { story } from '../../../libraries/library-scene/0.0.1/public';

export type StoryDocument = story.StoryDocument;
export const emptyStory = (): StoryDocument => ({ story: 1, scene: '', shots: [], interactions: [], effects: [] });
