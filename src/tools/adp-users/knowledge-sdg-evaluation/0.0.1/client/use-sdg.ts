/* What the views of an evaluation share before any of them is drawn: what every diagram does (useDiagram), the document
   it is about with its sections, what the verdicts come to, how a person looks at it, and what brings an element into
   view, as a link to it does. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type Diagram,
  REVEAL,
  type Shown,
  type Together,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import type { SdgDocument } from '../document';
import { type Finding, findingsOf } from '../format/findings';
import { partOf } from '../format/operations';
import { type Sectioned, sectionsOf } from '../format/sections';
import { type Weighed, weighed } from '../format/weighing';
import { type Look, keepSections, useLook } from './looks';
import { type Reading, useSource } from './use-source';

export type SdgShown = Shown<SdgDocument> & { together?: Together | undefined };
/** An element that is to come into view, and which time that was asked. */
export interface Sought {
  readonly element: string;
  readonly times: number;
}
export interface SdgState extends Diagram<SdgDocument, Finding> {
  readonly reading: Reading;
  readonly sections: Sectioned;
  readonly at: Weighed;
  readonly look: Look;
  readonly setLook: (to: Partial<Look>) => void;
  readonly words: string;
  readonly find: (words: string) => void;
  /* asked for another document than the one it is about */
  readonly choosing: boolean;
  readonly ask: (choosing: boolean) => void;
  readonly sought: Sought | null;
  /* selects an element and brings it into view */
  readonly seek: (element: string) => void;
  /* what the links to its elements arrive at */
  readonly room: RefObject<HTMLDivElement | null>;
  /* how the arrow keys go from one row to the next, where the view has rows */
  readonly step: RefObject<((by: number) => boolean) | null>;
}
const NONE: SdgDocument = {
  document: '',
  passages: [],
  verdicts: [],
  noConnection: [],
  linkedTargets: [],
  tensions: [],
};

/** What an element is linked by: the id of a passage, and of a target the id its links gave it, or its number. */
export function linkKeyOf(doc: DeepReadonly<SdgDocument>, element: string): string | undefined {
  const part = partOf(element);
  if (part?.what === 'p') {
    return part.id;
  }
  return part?.what === 't' ? (doc.linkedTargets.find(one => one.target === part.id)?.id ?? `@${part.id}`) : undefined;
}
/** The element a link leads to. */
function elementOfKey(doc: DeepReadonly<SdgDocument>, key: string): string | undefined {
  if (doc.passages.some(one => one.id === key)) {
    return `p:${key}`;
  }
  const target = doc.linkedTargets.find(one => one.id === key)?.target ?? (key.startsWith('@') ? key.slice(1) : '');
  return target ? `t:${target}` : undefined;
}

/** What every view of an evaluation is drawn from. */
export function useSdgState(shown: SdgShown): SdgState {
  const { host, item, pick } = shown;
  const diagram = useDiagram<SdgDocument, Finding>(shown, {
    name: 'The SDG evaluation',
    field: '.sdg-edit',
    idOf: (_doc, element) => element,
    findings: findingsOf,
  });
  const doc = diagram.doc ?? NONE;
  const reading = useSource(host, item, doc.document);
  const { source } = reading;
  const sections = useMemo(() => sectionsOf(source, doc), [source, doc]);
  const at = useMemo(() => weighed(doc), [doc]);
  const [look, setLook] = useLook(host, item);
  const [words, find] = useState('');
  const [choosing, ask] = useState(false);
  const [sought, setSought] = useState<Sought | null>(null);
  const room = useRef<HTMLDivElement>(null);
  const step = useRef<((by: number) => boolean) | null>(null);
  keepSections(item, sections);
  /* the Properties say of a passage whether the document still holds it, which is known once it is read */
  useEffect(() => {
    if (source) {
      host.shell.redraw({ sheet: true });
    }
  }, [source]);
  const seek = (element: string): void => {
    pick(element);
    setSought(was => ({ element, times: (was?.times ?? 0) + 1 }));
  };
  useEffect(() => {
    const element = room.current;
    const reveal = (event: Event): void => {
      const key = (event.target as HTMLElement).closest<HTMLElement>('[data-item]')?.dataset.item;
      const found = key && elementOfKey(doc, key);
      if (found) {
        event.preventDefault();
        seek(found);
      }
    };
    element?.addEventListener(REVEAL, reveal);
    return () => {
      element?.removeEventListener(REVEAL, reveal);
    };
  });
  /* what is selected comes into view once in every view it is opened in */
  const ready = !!source;
  useEffect(() => {
    const [one] = diagram.selecting.ids;
    if (one && ready) {
      setSought(was => ({ element: one, times: (was?.times ?? 0) + 1 }));
    }
  }, [shown.shows, ready]);
  return {
    ...diagram,
    reading,
    sections,
    at,
    look,
    setLook,
    words,
    find,
    choosing,
    ask,
    sought,
    seek,
    room,
    step,
  };
}

const STEPS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };
/** Whether an arrow key went to the row before or after. */
export const stepped = (event: KeyboardEvent, step: ((by: number) => boolean) | null): boolean => {
  const by = STEPS[event.key];
  return !!by && !event.altKey && !event.ctrlKey && !event.metaKey && !!step?.(by);
};
