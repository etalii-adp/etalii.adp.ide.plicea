/* An OpenMath sheet as the designer reads it whenever it is drawn: the file read into its sheet (format/sheet.ts) and
   what is wrong in it (format/findings.ts), each finding with the card or step it is in. The last text read is kept,
   so that the many draws of one text (a caret that moves, a hover, another's pointer) read it once. */
import { carriedIndex } from '../format/dictionaries';
import { findingsOf, type OmFinding } from '../format/findings';
import { notationsOf } from '../format/notations';
import { readSheet, stepMeaning, type SheetRead } from '../format/sheet';
import { idsOf, type Notations } from '../../../../libraries/library-math/0.0.1/public';
import { present } from '../../../../../core/platform/present';

export interface Read {
  readonly text: string;
  readonly read: SheetRead;
  /* each with the card or step it is in, where it is in one */
  readonly findings: ReadonlyArray<OmFinding & { element?: string }>;
}

let notations: Notations | undefined;
/** The notation of the carried dictionaries, made once. */
export const notationsNow = (): Notations => (notations ??= notationsOf());

let last: Read | undefined;

/** A text read and checked; the same answer for the same text as the time before. */
export function readOf(text: string): Read {
  if (last?.text === text) {
    return last;
  }
  const read = readSheet(text, notationsNow());
  /* the step or card an id is in */
  const owner = new Map<string, string>();
  for (const card of read.sheet.cards) {
    owner.set(card.id, card.id);
    for (const step of card.steps) {
      owner.set(step.id, step.id);
      for (const id of idsOf(stepMeaning(step, notationsNow()).om).keys()) {
        owner.set(id, step.id);
      }
    }
  }
  const findings = findingsOf(text, carriedIndex()).map(finding => {
    const element = finding.id ? owner.get(finding.id) : undefined;
    return element ? { ...finding, element } : finding;
  });
  last = { text, read, findings };
  return last;
}

/** What an error that refused something says. */
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* The keys of what can be selected on a sheet: a card, a step or a frame by its id, and an item of a step's formula
   by the step, the path to its row and its place there (s…@0.1#2). */
export const itemKey = (step: string, path: string, at: number): string => `${step}@${path}#${at}`;
/* The step, path and place a key of an OpenMath element names, or nothing where it is not one. */
export function partsOfKey(key: string): { step: string; path: string; at: number } | undefined {
  const found = /^([^@\s]+)@([^#\s]*)#(\d+)$/.exec(key);
  return found
    ? { step: present(found[1], 'found[1]'), path: present(found[2], 'found[2]'), at: Number(found[3]) }
    : undefined;
}
