/* What the page of a target audience personas diagram keeps before it is drawn: what every diagram does (useDiagram), the
   panel of descriptions, and the menu of the diagram as a whole. */
import {
  type Diagram,
  type MenuEntry,
  type Point,
  type SidePanel,
  useDiagram,
  useSidePanel,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { PersonasDocument } from '../document';
import { ICONS } from '../disk/values';
import { addPersona, addTopic, idOfElement, moveBy, placeOf } from '../format/operations';
import { type Finding, findingsOf } from '../format/findings';
import { arrange } from '../format/arrange';
import { PERSONA_BOX, TOPIC_BOX } from '../format/places';
import { cornerFor } from './offers';
import type { PersonasDrawn } from './drawn';
import type { PersonasShown } from './opened';

export interface PersonasState extends Diagram<PersonasDocument, Finding> {
  readonly panel: SidePanel;
  /* the words of the filter beside the breadcrumbs, which only this person sees, and what sets them */
  readonly filter: string;
  readonly setFilter: (words: string) => void;
  /* the menu of the diagram as a whole, at a place of the document */
  readonly everything: (place: Point) => MenuEntry[];
  /* what is drawn now, for a gesture that goes on while somebody else changes the diagram */
  readonly drawnNow: RefObject<PersonasDrawn | null>;
}

/** The state of a diagram that is open. */
export function usePersonasState(shown: PersonasShown): PersonasState {
  const drawnNow = useRef<PersonasDrawn>(null);
  const panel = useSidePanel(shown.host, 'knowledge-target-audience-personas/descriptions', {
    least: 220,
    most: 640,
    first: 300,
  });
  const [filter, setFilter] = useState('');
  const diagram = useDiagram<PersonasDocument, Finding>(shown, {
    name: 'The target audience personas diagram',
    field: '.tap-edit',
    mover: element =>
      placeOf(element)?.what === 'o'
        ? undefined
        : {
            by: (doc, dx, dy) => {
              moveBy(doc, element, dx, dy);
            },
          },
    idOf: idOfElement,
    findings: findingsOf,
  });
  const entry = (label: string, icon: string, run: () => void): MenuEntry => ({
    label,
    icon,
    disabled: diagram.no,
    action: run,
  });
  return {
    ...diagram,
    panel,
    filter,
    setFilter,
    drawnNow,
    everything: place => [
      entry('Add Topic Here', ICONS.topic, () => {
        diagram.run(d => addTopic(d, cornerFor(place, TOPIC_BOX)), true);
      }),
      entry('Add Persona Here', ICONS.persona, () => {
        diagram.run(d => addPersona(d, cornerFor(place, PERSONA_BOX)), true);
      }),
      '-',
      entry('Tidy Up', 'sort', () => {
        diagram.run(arrange);
      }),
      ...diagram.noteEntries(),
      ...diagram.offered(),
    ],
  };
}
