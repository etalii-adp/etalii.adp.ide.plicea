/* How a mind map is shared by a collaboration (spec 102): its nodes, each an object of its own (nodes.ts). Nothing
   here reads a disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { SharedForm } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { MIND_LINES, treeOf, type MindShared, type MindTree } from './nodes';
import { needsIds, nodesOf } from './nodes-of';
import { perhaps, present } from '../../../../../../core/platform/present';
import { spelledNow } from '../../../../../../core/platform/texts/former-keys';

const isTree = (value: unknown): value is MindTree =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as MindTree).root === 'object' &&
  perhaps<unknown>((value as MindTree).root) !== null &&
  typeof (value as MindTree).root.text === 'string';
const EMPTY_TREE: MindTree = { root: { text: 'Central topic' } };

/* A mind map's file is JSON of its tree, which a guest's page reads as the host's does. A guest is welcomed with its
   nodes, orders and all, so that both hold the same nodes and a node that is moved goes to the same place in both. */
export const form: SharedForm = {
  kind: 'knowledge-mind-map',
  fileKind: 'adp/knowledge-mind-map@0.0.1',
  called: 'mind map',
  lines: MIND_LINES,
  sharedOf: (doc, before) => nodesOf(isTree(doc) ? doc : EMPTY_TREE, before as MindShared | undefined),
  docOf: shared => treeOf(shared as MindShared),
  rewrite: doc => !isTree(doc) || needsIds(doc),
  welcomeText: (identity, shared) =>
    JSON.stringify({
      identity: { id: identity.id, name: identity.name, kind: identity.kind },
      nodes: (shared as MindShared).objects.map(MIND_LINES.lineOf),
    }),
  welcomed: text => {
    try {
      const read = JSON.parse(text) as { identity?: Partial<DocumentIdentity>; nodes?: unknown };
      const { id, name, kind } = read.identity ?? {};
      if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof kind !== 'string' ||
        !Array.isArray(read.nodes)
      ) {
        return { error: 'The mind map cannot be read.' };
      }
      const objects = [];
      for (const line of read.nodes) {
        const node = typeof line === 'string' ? MIND_LINES.objectOf(line) : undefined;
        if (!node) {
          return { error: 'A node of the mind map cannot be read.' };
        }
        objects.push(node);
      }
      return {
        identity: { header: [], id, name, kind },
        shared: present(MIND_LINES.settled, 'MIND_LINES.settled')({ objects }),
      };
    } catch {
      return { error: 'The mind map cannot be read.' };
    }
  },
  pageText: (_identity, shared) => JSON.stringify(treeOf(shared as MindShared), null, 2) + '\n',
  pageDoc: text => {
    try {
      const doc: unknown = spelledNow(JSON.parse(text));
      return isTree(doc) ? { doc } : { error: 'A mind map has a central topic.' };
    } catch {
      return { error: 'The mind map cannot be read.' };
    }
  },
};
