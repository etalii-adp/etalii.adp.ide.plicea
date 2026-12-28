/* What the file of a Scene story holds: the story as the scene library knows it (library-scene, story/document.ts), and
   what a story holds that nothing was said of yet. */
import type { StoryDocument } from '../../../libraries/library-scene/0.0.1/public';

export type { StoryDocument };
export const emptyStory = (): StoryDocument => ({ story: 1, scene: '', shots: [], interactions: [], effects: [] });
