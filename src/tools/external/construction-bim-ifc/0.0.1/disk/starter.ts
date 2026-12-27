/* What a new BIM model starts with: a small house whose measures follow its parameters where a person adds one, and an
   empty ground floor where the agent does, on which it builds (../document.ts). */
import { emptyModel, exampleModel } from '../document';

export const newExampleFile = (name: string): string => exampleModel(name);
export const newEmptyFile = (name: string): string => emptyModel(name);
