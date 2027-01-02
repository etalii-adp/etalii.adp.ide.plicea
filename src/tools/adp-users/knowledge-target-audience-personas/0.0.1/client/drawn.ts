/* What is drawn of a target audience personas diagram at a moment, and what the status bar says of it. */
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { PersonasDocument } from '../document';
import { type Laid, laidOut } from './layout';

type Diagram = DeepReadonly<PersonasDocument>;
/** What is drawn of a diagram at this moment. */
export interface PersonasDrawn {
  readonly doc: Diagram;
  readonly laid: Laid;
}
export const drawnOf = (doc: Diagram): PersonasDrawn => ({ doc, laid: laidOut(doc) });

const counted = (many: number, one: string): string => `${many} ${one}${many === 1 ? '' : 's'}`;
/** What the status bar says of a diagram. */
export const summaryOf = ({ topics, personas, opinions }: Diagram): string =>
  [counted(topics.length, 'topic'), counted(personas.length, 'persona'), counted(opinions.length, 'opinion')].join(
    ', ',
  );
