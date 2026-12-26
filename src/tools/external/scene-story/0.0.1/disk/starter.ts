/* What a new Scene Story starts with: no scene yet and nothing in it, which a person or the agent fills. A story is
   about a scene of the project, so there is none to show before it names one. */
import { emptyStory, type StoryDocument } from '../document';

export const newExampleFile = (): StoryDocument => emptyStory();
export const newEmptyFile = (): StoryDocument => emptyStory();
