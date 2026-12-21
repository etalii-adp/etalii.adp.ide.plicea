/* How a knowledge table is shared by a collaboration (spec 102, applied to the knowledge designer): the table, its
   properties, its views and its rows, each an object of its own (objects.ts). Nothing here reads a disk, draws,
   or knows a network. */
import type { DocumentIdentity } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { KnowledgeTableDocument } from '../../document';
import { readTable, writeTable } from '../../disk/disk';
import { TABLE_LINES, tableDocOf, tableSharedOf, type TableObject, type TableShared } from './objects';
import { present } from '../../../../../../core/platform/present';

const isDocument = (value: unknown): value is KnowledgeTableDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as KnowledgeTableDocument).properties) &&
  Array.isArray((value as KnowledgeTableDocument).views) &&
  Array.isArray((value as KnowledgeTableDocument).rows);
const EMPTY: KnowledgeTableDocument = { properties: [], views: [], rows: [] };
const UNREAD = 'The knowledge table cannot be read.';

/* A knowledge table is an .adp of its own, whose text a guest's page reads and writes as the host's page does its file
   (disk/disk.ts). A guest is welcomed with its objects, orders and all, so that both hold the same rows in the same
   order. */
export const form: Sharing = kit => ({
  kind: 'knowledgetable',
  fileKind: 'adp/knowledge-designer@0.0.1',
  called: 'knowledge table',
  lines: TABLE_LINES as unknown as Lines,
  sharedOf: (doc, before) =>
    tableSharedOf(kit.ordersOf, isDocument(doc) ? doc : EMPTY, before as TableShared | undefined),
  docOf: shared => tableDocOf(shared as TableShared),
  welcomeText: (identity, shared) =>
    JSON.stringify({
      identity: { id: identity.id, name: identity.name, kind: identity.kind },
      objects: (shared as TableShared).objects.map(TABLE_LINES.lineOf),
    }),
  welcomed: text => {
    try {
      const read = JSON.parse(text) as { identity?: Partial<DocumentIdentity>; objects?: unknown };
      const { id, name, kind } = read.identity ?? {};
      if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof kind !== 'string' ||
        !Array.isArray(read.objects)
      ) {
        return { error: UNREAD };
      }
      const objects: TableObject[] = [];
      for (const line of read.objects) {
        const object = typeof line === 'string' ? TABLE_LINES.objectOf(line) : undefined;
        if (!object) {
          return { error: 'A part of the knowledge table cannot be read.' };
        }
        objects.push(object);
      }
      return {
        identity: { header: [], id, name, kind },
        shared: present(TABLE_LINES.settled, 'TABLE_LINES.settled')({ objects }),
      };
    } catch {
      return { error: UNREAD };
    }
  },
  pageText: (identity, shared) => writeTable(identity, tableDocOf(shared as TableShared)),
  pageDoc: text => {
    const read = readTable(text);
    return 'error' in read ? { error: read.error } : { doc: read.table };
  },
});
