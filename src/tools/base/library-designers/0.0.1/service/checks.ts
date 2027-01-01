/* What is wrong in the file of a document that opens in one of the generic designers, for the tool of a kind that does
   (its service/checks/checks.ts): a form with a field of a kind it has no control for or a value its control cannot
   show, a checklist with a result that is none of the three, and a diagram of steps with a step of a type its tool
   does not have or an arrow that leads to no step. */
import {
  type Check,
  checked,
  either,
  flag,
  isObject,
  listOf,
  number,
  objectOf,
  oneOf,
  outOfRange,
  text,
} from '../../../../../core/platform/service/checking';
import type { DocumentChecks } from '../../../../../core/platform/service/statement';
import { namesIn } from '../../../../../core/platform/fields';
import { RESULTS } from '../check/document';
import { STEP_FLAGS, type StepKind } from '../flow/document';
import type { FormField } from '../form/document';

/* a list with a place for each of its members, each held to a check of its own */
const placesOf =
  (what: string, ...places: Check[]): Check =>
  (value, path, found) => {
    if (!Array.isArray(value) || value.length !== places.length) {
      found.push(`${path} is not ${what}`);
      return;
    }
    places.forEach((check, at) => {
      check(value[at], `${path}[${at}]`, found);
    });
  };

/* a text, or a number, which a file in YAML may write without quotes and a control shows as well */
const written = either(text, number);
/* what the value of a field is, by the kind of its control */
const VALUES: Readonly<Record<FormField[1], Check>> = {
  sel: written,
  text: written,
  mono: written,
  num: written,
  area: written,
  secret: written,
  ref: text,
  tog: flag,
  chips: listOf(written),
};
const KINDS = oneOf(...namesIn(VALUES));
/* a setting: its label, the kind of its control and its value, and the id of the item where it names one */
const field: Check = (value, path, found) => {
  const kind: unknown = Array.isArray(value) ? value[1] : undefined;
  const known = namesIn(VALUES).find(one => one === kind);
  if (!known) {
    placesOf('a setting: a label, a kind and a value', text, KINDS, () => undefined)(value, path, found);
  } else if (known === 'ref') {
    placesOf('a reference: a label, "ref", a name and an id', text, KINDS, VALUES.ref, text)(value, path, found);
  } else if (known === 'sel' && Array.isArray(value) && value.length > 3) {
    const choices = 'a choice: a label, "sel", a value and what can be chosen';
    placesOf(choices, text, KINDS, VALUES.sel, listOf(written))(value, path, found);
  } else {
    placesOf('a setting: a label, a kind and a value', text, KINDS, VALUES[known])(value, path, found);
  }
};
const FORM = objectOf({ sections: listOf(placesOf('a section: a title and its settings', text, listOf(field))) });

/** What is wrong in a document of the designer of form-based settings (FormDocument). */
export const formChecks: DocumentChecks = ({ document }) => checkedOf(document, FORM);

const ROWS = objectOf({
  rows: listOf(placesOf('a row: what is checked, its result and who does it', text, oneOf(...RESULTS), text)),
  lastRun: text,
});

/** What is wrong in a document of the designer of what is checked row by row (CheckDocument). */
export const rowChecks: DocumentChecks = ({ document }) => checkedOf(document, ROWS);

/** The check of a document of the diagram of steps (FlowDocument) of a tool that has steps of these types. */
export const flowChecks = (...types: readonly StepKind[]): DocumentChecks => {
  const step = objectOf(
    {
      id: text,
      n: text,
      t: oneOf(...types),
      x: number,
      y: number,
      f: oneOf(...STEP_FLAGS),
      about: text,
      onError: text,
      retries: number,
      timeout: text,
    },
    ['n', 't', 'x', 'y'],
  );
  const flow = objectOf({
    nodes: listOf(step),
    edges: listOf(placesOf('an arrow: the step it leaves and the step it leads to', number, number)),
    /* the notes on it are checked where every diagram's are (src/core/platform/service/notes/checks.ts) */
    notes: () => undefined,
  });
  return ({ document }) =>
    checkedOf(document, flow, (held, found) => {
      const steps = Array.isArray(held.nodes) ? held.nodes.length : 0;
      for (const end of [0, 1]) {
        outOfRange(held.edges, 'edges', end, steps, found, 'step');
      }
    });
};

/* What a check finds in a document; of a file that reads as none, that alone: some of these tools keep theirs as JSON
   and others as YAML, so it is said in words that hold for both. */
function checkedOf(
  document: unknown,
  form: Check,
  more?: (document: Record<string, unknown>, found: string[]) => void,
): string[] {
  return isObject(document) ? checked(document, form, more) : ['it does not read as a document of its tool'];
}
