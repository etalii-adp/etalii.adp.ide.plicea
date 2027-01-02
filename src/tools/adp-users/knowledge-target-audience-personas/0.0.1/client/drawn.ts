/* What is drawn of a target audience personas diagram at a moment, and what the status bar says of it. */
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { PersonasDocument } from '../document';
import { type Kept, keptBy } from '../format/filter';
import { type Laid, laidOut } from './layout';

type Diagram = DeepReadonly<PersonasDocument>;
/** What is drawn of a diagram at this moment. */
export interface PersonasDrawn {
  readonly doc: Diagram;
  readonly laid: Laid;
  /* what the filter keeps, and null while there is none */
  readonly kept: Kept | null;
}
export const drawnOf = (doc: Diagram, filter: string): PersonasDrawn => ({
  doc,
  laid: laidOut(doc),
  kept: keptBy(doc, filter),
});

const counted = (many: number, one: string): string => `${many} ${one}${many === 1 ? '' : 's'}`;
/** What the status bar says of a diagram, and of what its filter found. */
export const summaryOf = ({ doc: { topics, personas, opinions }, kept }: PersonasDrawn): string =>
  [
    ...(kept ? [`${kept.found || 'nothing'} found`] : []),
    counted(topics.length, 'topic'),
    counted(personas.length, 'persona'),
    counted(opinions.length, 'opinion'),
  ].join(', ');
