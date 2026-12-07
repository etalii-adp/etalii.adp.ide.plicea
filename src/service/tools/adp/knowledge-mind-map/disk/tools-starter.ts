/* What a new mind map starts with: a small document that shows what the tool is for, which a person makes their
   own. Every node has an id of its own from the start, as every node a person adds gets one. */
import type { MindMapDocument, MindNode } from '../../../../../client/tools/adp/knowledge-mind-map/tools-document';

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
/* a new id of a node: twelve letters and digits at random */
const nodeId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(12))].map(byte => DIGITS[byte % DIGITS.length]).join('');
/* a node with its id, and its branches */
const node = (text: string, children?: MindNode[]): MindNode => ({
  id: nodeId(),
  text,
  ...(children ? { children } : {}),
});

export const starter = (name: string): MindMapDocument => ({
  root: node(name, [
    node('Why', [node('The need'), node('Who it is for')]),
    node('What', [node('In scope'), node('Out of scope')]),
    node('How', [node('First step'), node('Risks')]),
    node('Open questions'),
  ]),
});
