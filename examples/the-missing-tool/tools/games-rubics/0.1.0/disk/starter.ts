/* What a new item of Rubics Cube solver starts with: a solved cube, for a person and for the agent. */
import { emptyDocument, type ToolDocument } from '../document';

export const newExampleFile = (_name: string): ToolDocument => emptyDocument();
export const newEmptyFile = (_name: string): ToolDocument => emptyDocument();
