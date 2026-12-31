/* How a technology radar is shared by a collaboration (spec 102): each trend an object of its own. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';
import type { HypeCycleDocument, HypeTrend } from '../../document';
import { nonEmpty } from '../../../../../../core/platform/present';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

const isDocument = (value: unknown): value is HypeCycleDocument => {
  const trends = (value as Partial<HypeCycleDocument> | null)?.trends;
  return Array.isArray(trends) && trends.every(one => typeof (one as HypeTrend | null)?.name === 'string');
};
const partsOf = (doc: HypeCycleDocument): DocumentPart[] =>
  doc.trends.map(value => ({ list: 'trends', key: nonEmpty(value.id) ?? value.name, value }));

export const form: Sharing = sharedWithNotes(kit =>
  kit.partsForm<HypeCycleDocument>({
    kind: 'gartner-technology-radar',
    fileKind: 'adp/gartner-technology-radar@0.0.1',
    called: 'Technology radar',
    isDocument,
    empty: file.empty,
    partsOf,
    docOf: parts => ({ trends: parts.map(part => part.value as HypeTrend) }),
    text: file.text,
  }),
);
