/* What keeps the generic designers from reading a document: a form whose settings are no lists of a label, a kind and a
   value, a checklist whose rows are no three texts, and a diagram whose steps have no name or no place. What they can
   show and is wrong all the same, as a step of a type the tool does not have, is no fault here: it is listed in the
   Problems (service/checks.ts). */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  not,
  number,
  object,
  text,
  type Fault,
} from '../../../../core/platform/client/reading';
import { notesOf } from '../../../../core/platform/client/reading-notes';

type Reading = (value: unknown, path: string) => Fault | undefined;

const written: Reading = (value, path) => text(value, path) && number(value, path) && not(path, 'a text or a number');
/* a list that starts with these, each read in its place */
const places =
  (...reads: Reading[]): Reading =>
  (value, path) =>
    Array.isArray(value)
      ? first(...reads.map((read, at) => needed(value[at], `${path}[${at}]`, read)))
      : not(path, 'a list');

const VALUES: Readonly<Record<string, Reading>> = { tog: flag, chips: list(written), ref: text };
const setting: Reading = (value, path) => {
  const kind: unknown = Array.isArray(value) ? value[1] : undefined;
  return places(text, text, (typeof kind === 'string' ? VALUES[kind] : undefined) ?? written)(value, path);
};
/** What keeps a form from being read. */
export const formReads = document(doc => needed(doc.sections, 'sections', list(places(text, list(setting)))));

/** What keeps a checklist from being read. */
export const rowReads = document(doc =>
  first(needed(doc.rows, 'rows', list(places(text, text, text))), needed(doc.lastRun, 'lastRun', text)),
);

const step = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.n, `${at}.n`, text),
    needed(members.t, `${at}.t`, text),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    maybe(members.about, `${at}.about`, text),
    maybe(members.onError, `${at}.onError`, text),
    maybe(members.retries, `${at}.retries`, number),
    maybe(members.timeout, `${at}.timeout`, text),
  ),
);
/** What keeps a diagram of steps from being read. */
export const flowReads = document(doc =>
  first(needed(doc.nodes, 'nodes', list(step)), needed(doc.edges, 'edges', list(places(number, number))), notesOf(doc)),
);
