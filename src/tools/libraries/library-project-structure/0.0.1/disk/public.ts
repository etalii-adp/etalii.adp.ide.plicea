/* What the disk/ folders of the tools take of the library, which knows neither Node nor a page: what a new canvas of a project's structure starts with: a note that says how it is worked with, linked to a design
   pattern, as what the tool offers of the project itself is in its Toolbox. */
import { withShortGuids } from '../../../../../core/platform/ids';
import type { StructureDocument } from '../document';

export type { StructureDocument };

/* a new canvas, for a language by the name a person knows it by;
   the names below stand for ids, and are no word the document has elsewhere: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const exampleOf = (language: string): StructureDocument =>
  withShortGuids<StructureDocument>(
    {
      elements: [
        {
          id: 'the-note',
          is: 'note',
          x: 0,
          y: 0,
          width: 300,
          height: 210,
          text: `# How this works\n- Drag a **${language} type** from the Toolbox\n- Drag a shape or a design pattern beside it\n- Point at an element, and drag from one of its anchors to link it\n- Select a type and change *Shown as* in the Properties`,
          colour: 'yellow',
        },
        {
          id: 'the-pattern',
          is: 'figure',
          x: 420,
          y: 50,
          width: 150,
          height: 110,
          figure: 'pattern/strategy',
          label: 'Strategy',
        },
      ],
      relations: [{ id: 'the-link', from: 'the-note', to: 'the-pattern', label: 'for example' }],
    },
    ['the-note', 'the-pattern', 'the-link'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: no element and no relation. */
export const emptyCanvas = (): StructureDocument => ({ elements: [], relations: [] });
