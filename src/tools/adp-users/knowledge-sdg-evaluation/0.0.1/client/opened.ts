/* The tool of an SDG evaluation: the ways it is worked in, what Select All and Delete are about, and what the Properties
   show. Its views are handed in by their template (opened.tsx). */
import type { VNode } from 'preact';
import { type DeepReadonly, type Tool, togetherOf, toolBy } from '../../../../../core/client/portal/tool/kit';
import type { SdgDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { elementsOf, partOf, removeElements } from '../format/operations';
import type { SdgEdits } from './edits';
import { SHEETS, severalSheet } from './sheets/sheets';
import type { SdgShown, SdgState } from './use-sdg';
import { WAYS } from './ways';

/** What every view of an evaluation is drawn with. */
export interface SdgDrawn {
  readonly shown: SdgShown;
  readonly state: SdgState;
  readonly edits: SdgEdits;
  readonly doc: DeepReadonly<SdgDocument>;
  /* what is linked with an item of another document, by what it is linked by */
  readonly linked: ReadonlySet<string>;
  /* whether the words of a passage are gone from the document */
  readonly lost: (passage: string) => boolean;
}

export const viewWith = ({ Sdg }: { Sdg: (props: SdgShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<SdgDocument>({
      View: given => Sdg({ ...given, together: togetherOf(host, given.item) }),
      empty: newEmptyFile,
      notes: true,
      notesIn: 'ring',
      ways: WAYS,
      selection: {
        all: elementsOf,
        remove: (doc, elements) => {
          removeElements(doc, elements);
        },
        several: severalSheet,
      },
      sheet: (doc, element, sheets) => {
        const part = partOf(element);
        return part ? SHEETS[part.what](doc, part.id, element, sheets) : null;
      },
    }),
  );
