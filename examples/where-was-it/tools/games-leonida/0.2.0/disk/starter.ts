/* What a new map starts with, for a person and for the agent: the sketch, without a height or a find. */
import type { ToolDocument } from '../document';
import { sketch } from '../model/sketch';

export const newExampleFile = (_name: string): ToolDocument => sketch();
export const newEmptyFile = (_name: string): ToolDocument => sketch();
