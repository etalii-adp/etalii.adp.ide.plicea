/* What of a causal loop diagram another tool's service may use (etalii.adp spec 110, FR-027): how the text of its file is
   read as its document. */
import type { CausalLoopDocument } from '../document';
import { agent } from './agent/agent';

export const readDiagram = (text: string): CausalLoopDocument => agent.read(text);
