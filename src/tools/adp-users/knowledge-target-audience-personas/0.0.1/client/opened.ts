/* The tool of a target audience personas diagram, as the document area opens it: what it shows, what it offers, and what
   its keys and the Properties change. */
import { type Shown, type Together, type Tool, togetherOf, toolBy } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { PersonasDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { elementsOf, removeElements } from '../format/operations';
import { followElements } from './follow';
import { OFFERS, WAYS, addOffered } from './offers';
import { sheetOf } from './sheets';

/** What the page of a diagram is handed to show. */
export type PersonasShown = Shown<PersonasDocument> & { together?: Together | undefined };

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ Personas }: { Personas: (props: PersonasShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PersonasDocument>({
      View: given => Personas({ ...given, together: togetherOf(host, given.item) }),
      empty: newEmptyFile,
      notes: true,
      follow: followElements,
      offers: [{ title: 'Target audience personas', entries: OFFERS }],
      ways: WAYS,
      selection: {
        all: doc => elementsOf(doc),
        remove: (doc, elements) => void removeElements(doc, elements),
      },
      add: addOffered,
      sheet: (doc, element, sheets) => sheetOf(doc, element, { ...sheets, host }),
    }),
  );
