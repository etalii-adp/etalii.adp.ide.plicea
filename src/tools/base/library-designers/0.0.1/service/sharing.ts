/* How the documents of the generic designers are shared by a collaboration (etalii.adp spec 102), for the tool of a kind
   that opens in one, which hands in what it is called and the form of its file: each setting of a form, each row of a
   checklist and each step and arrow of a diagram is an object of its own, so that two people who change two of them
   keep both changes. None of them needs an id in the file: a setting is known by its label, a row by what it checks
   and a step by its id or its name, and the second of a name is told from the first. */
import type { TextForm } from '../../../../../core/platform/disk';
import { nth } from '../../../../../core/platform/present';
import { sharedWithNotes } from '../../../../../core/platform/service/notes/collaborate';
import type { DocumentPart, Sharing } from '../../../../../core/platform/service/sharing';
import { emptyCheck, type CheckDocument, type CheckRow } from '../check/document';
import { emptyFlow, type FlowDocument, type Step } from '../flow/document';
import { keyOfStep } from '../flow/edits';
import { emptyForm, type FormDocument, type FormField, type FormSection } from '../form/document';

/** What a tool says of its document to share it: its kind, what a person calls it, and how its file is read and
    written. */
export interface SharedAs<D> {
  readonly kind: string;
  readonly called: string;
  readonly file: { readonly text: TextForm<D> };
}
const fileKind = (kind: string): string => `adp/${kind}@0.0.1`;
const listIn = (value: unknown, name: string): boolean =>
  typeof value === 'object' && value !== null && Array.isArray((value as Record<string, unknown>)[name]);

/* A section is an object before those of its settings, in the one list of the form. A setting that is added to a
   section while another takes the section away goes on in the section before it. */
interface SharedSection {
  readonly section: string;
}
interface SharedField {
  readonly label: string;
  readonly kind: FormField[1];
  readonly value: FormField[2];
  /* what a reference names, or what can be chosen */
  readonly more?: FormField[3];
}
const sectionsOf = (doc: FormDocument): DocumentPart[] =>
  doc.sections.flatMap(([section, fields]) => [
    { list: 'form', key: `s ${section}`, value: { section } satisfies SharedSection },
    ...fields.map(([label, kind, value, more]) => ({
      list: 'form',
      key: `f ${label}`,
      value: { label, kind, value, ...(more === undefined ? {} : { more }) } satisfies SharedField,
    })),
  ]);
function formDoc(parts: readonly DocumentPart[]): FormDocument {
  const sections: FormSection[] = [];
  for (const part of parts) {
    const held = part.value as SharedField | SharedSection;
    if ('section' in held) {
      sections.push([held.section, []]);
      continue;
    }
    if (!sections.length) {
      sections.push(['General', []]);
    }
    const { label, kind, value, more } = held;
    nth(sections, sections.length - 1)[1].push([
      label,
      kind,
      value,
      ...(more === undefined ? [] : [more]),
    ] as FormField);
  }
  return { sections };
}
/** How a tool whose document is a form shares it. */
export const formSharing =
  ({ kind, called, file }: SharedAs<FormDocument>): Sharing =>
  kit =>
    kit.partsForm<FormDocument>({
      kind,
      fileKind: fileKind(kind),
      called,
      isDocument: (value): value is FormDocument => listIn(value, 'sections'),
      empty: emptyForm,
      partsOf: sectionsOf,
      docOf: formDoc,
      text: file.text,
    });

interface SharedRow {
  readonly what: string;
  readonly result: CheckRow[1];
  readonly owner: string;
}
/** How a tool whose document is a checklist shares it. */
export const rowSharing =
  ({ kind, called, file }: SharedAs<CheckDocument>): Sharing =>
  kit =>
    kit.partsForm<CheckDocument>({
      kind,
      fileKind: fileKind(kind),
      called,
      isDocument: (value): value is CheckDocument => listIn(value, 'rows'),
      empty: emptyCheck,
      partsOf: doc => [
        ...doc.rows.map(([what, result, owner]) => ({
          list: 'rows',
          key: what,
          value: { what, result, owner } satisfies SharedRow,
        })),
        { list: '', key: 'lastRun', value: doc.lastRun },
      ],
      docOf: parts => ({
        rows: parts.flatMap((part): CheckRow[] => {
          const { what, result, owner } = part.value as SharedRow;
          return part.list === 'rows' ? [[what, result, owner]] : [];
        }),
        lastRun: (parts.find(part => part.key === 'lastRun' && !part.list)?.value as string | undefined) ?? '',
      }),
      text: file.text,
    });

/* what each step is known by: the second of a name is told from the first */
function keysOf(steps: readonly Step[]): string[] {
  const seen = new Map<string, number>();
  return steps.map(step => {
    const key = keyOfStep(step) ?? '';
    const times = (seen.get(key) ?? 0) + 1;
    seen.set(key, times);
    return times === 1 ? key : `${key}#${times}`;
  });
}
function stepParts(doc: FlowDocument): DocumentPart[] {
  const keys = keysOf(doc.nodes);
  return [
    ...doc.nodes.map((value, at) => ({ list: 'nodes', key: nth(keys, at), value })),
    ...doc.edges.flatMap(([from, to]) => {
      const value = [keys[from], keys[to]];
      return value.includes(undefined) ? [] : [{ list: 'edges', key: value.join(' > '), value }];
    }),
  ];
}
function flowDoc(parts: readonly DocumentPart[]): FlowDocument {
  const steps = parts.filter(part => part.list === 'nodes');
  const places = new Map(steps.map((part, at) => [part.key, at]));
  return {
    nodes: steps.map(part => part.value as Step),
    /* an arrow whose step somebody else took away goes with it */
    edges: parts.flatMap(part => {
      const [from, to] = part.list === 'edges' ? (part.value as string[]).map(key => places.get(key)) : [];
      return from === undefined || to === undefined ? [] : [[from, to] as [number, number]];
    }),
  };
}
/** How a tool whose document is a diagram of steps shares it, with the notes on it. */
export const flowSharing = ({ kind, called, file }: SharedAs<FlowDocument>): Sharing =>
  sharedWithNotes(kit =>
    kit.partsForm<FlowDocument>({
      kind,
      fileKind: fileKind(kind),
      called,
      isDocument: (value): value is FlowDocument => listIn(value, 'nodes') && listIn(value, 'edges'),
      empty: emptyFlow,
      partsOf: stepParts,
      docOf: flowDoc,
      text: file.text,
    }),
  );
