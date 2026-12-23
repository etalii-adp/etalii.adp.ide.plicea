/* What a new canvas starts with: a note that says how it is worked with, linked to a design pattern, as what the tool
   offers of the project itself is in its Toolbox; and nothing where the agent adds one, to fill it itself. */
import {
  emptyCanvas,
  exampleOf,
  type StructureDocument,
} from '../../../../libraries/library-project-structure/0.0.1/disk/public';

export const newExampleFile = (): StructureDocument => exampleOf('TypeScript');
export const newEmptyFile = emptyCanvas;
