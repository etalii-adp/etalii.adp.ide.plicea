/* What is wrong in an OpenMath sheet (etalii.adp spec 122, FR-040 to FR-045), each said on the line it is written in:
   as errors, where the text is no XML or holds no OpenMath, an element OpenMath does not have, two objects of one id,
   a reference to an id the file does not have, references that refer to each other round in a circle, a symbol a
   dictionary that is known does not have, a binder with no variables and a variable bound twice by one binder; as
   warnings, a symbol of a dictionary that is not known, an application with more or fewer arguments than its symbol's
   signature takes, a step that goes on from a step that is not there, and a place still empty. */
import {
  childrenOf,
  isEmptyPlace,
  placeOf,
  readOpenMath,
  referenced,
  type Om,
} from '../../../../libraries/library-math/0.0.1/public';
import type { DictionaryIndex } from './dictionaries';
import { SHEET_CD } from './sheet';
import { present } from '../../../../../core/platform/present';

export interface OmFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
  /* the id of the object it is about, where it has one */
  readonly id?: string;
}

/** What is wrong in the text of an OpenMath file, with the symbols of the dictionaries an index holds. */
export function findingsOf(text: string, index: DictionaryIndex): OmFinding[] {
  if (!text.trim()) {
    return [];
  }
  const read = readOpenMath(text);
  if (read.fault) {
    return [
      {
        severity: 'error',
        message: `This is no well-formed XML: ${read.fault.message}`,
        line: read.fault.line,
        column: read.fault.column,
      },
    ];
  }
  const found: OmFinding[] = read.faults.map(fault => ({ severity: 'error' as const, ...fault }));
  const at = (om: Om): { line: number; column: number } =>
    om.span ? placeOf(text, om.span.start) : { line: 1, column: 1 };
  const say = (severity: 'error' | 'warning', om: Om, message: string, id?: string): void => {
    found.push({ severity, message, ...at(om), ...(id ? { id } : {}) });
  };

  /* every object, with the id of the nearest object around it that has one */
  const all: Array<{ om: Om; owner?: string }> = [];
  const visit = (om: Om, owner?: string): void => {
    const here = om.id ?? owner;
    all.push({ om, ...(here ? { owner: here } : {}) });
    for (const child of childrenOf(om)) {
      visit(child, here);
    }
  };
  for (const { om } of read.objects) {
    visit(om);
  }

  /* ids and references */
  const ids = new Map<string, Om>();
  for (const { om } of all) {
    if (om.id === undefined) {
      continue;
    }
    if (ids.has(om.id)) {
      say('error', om, `The id ${om.id} is given to two objects.`, om.id);
    } else {
      ids.set(om.id, om);
    }
  }
  const refersTo = new Map<string, string[]>();
  for (const { om, owner } of all) {
    if (om.kind !== 'OMR') {
      continue;
    }
    if (!om.href.includes('#') || /^[a-z][\w+.-]*:/i.test(om.href)) {
      continue;
    }
    const id = referenced(om.href);
    if (!ids.has(id)) {
      say('error', om, `The reference ${om.href} names no object of this file.`, owner);
    } else if (owner) {
      refersTo.set(owner, [...(refersTo.get(owner) ?? []), id]);
    }
  }
  const cycle = circleOf(refersTo);
  if (cycle) {
    say(
      'error',
      present(ids.get(present(cycle[0], 'cycle[0]')), "ids.get(present(cycle[0], 'cycle[0]'))"),
      `References go round in a circle: ${cycle.join(' → ')}.`,
      cycle[0],
    );
  }

  /* symbols, signatures and binders */
  const stepIds = new Set<string>();
  for (const { om } of all) {
    if (
      om.kind === 'OMATTR' &&
      om.id &&
      om.pairs.some(
        pair =>
          pair.key.kind === 'OMS' &&
          pair.key.cd === SHEET_CD &&
          (pair.key.name === 'step' || pair.key.name === 'relation'),
      )
    ) {
      stepIds.add(om.id);
    }
  }
  for (const { om, owner } of all) {
    if (om.kind === 'OMS') {
      if (om.cd === SHEET_CD && index.symbol(om.cd, om.name)) {
        continue;
      }
      if (!index.dictionaries.has(om.cd)) {
        say('warning', om, `The dictionary ${om.cd} is not known here, so ${om.cd}.${om.name} is not checked.`, owner);
      } else if (!index.symbol(om.cd, om.name)) {
        say('error', om, `The dictionary ${om.cd} has no symbol ${om.name}.`, owner);
      }
    }
    if (om.kind === 'OMA' && om.head.kind === 'OMS') {
      const arity = index.symbol(om.head.cd, om.head.name)?.arity;
      const count = om.args.length;
      if (arity && (count < arity.min || (arity.max !== undefined && count > arity.max))) {
        const takes =
          arity.max === undefined
            ? `at least ${arity.min}`
            : arity.min === arity.max
              ? `${arity.min}`
              : `${arity.min} to ${arity.max}`;
        say(
          'warning',
          om,
          `${om.head.cd}.${om.head.name} takes ${takes} ${takes === '1' ? 'argument' : 'arguments'}, and is given ${count}.`,
          owner,
        );
      }
    }
    if (om.kind === 'OMBIND') {
      if (!om.vars.length) {
        say('error', om, 'A binder binds no variable.', owner);
      }
      const names = om.vars
        .map(one => (one.kind === 'OMATTR' ? one.object : one))
        .map(one => (one.kind === 'OMV' ? one.name : ''));
      const twice = names.find((name, n) => name && names.indexOf(name) !== n);
      if (twice) {
        say('error', om, `The variable ${twice} is bound twice by one binder.`, owner);
      }
    }
    if (isEmptyPlace(om)) {
      say('warning', om, 'A place of a formula is still empty.', owner);
    }
    if (om.kind === 'OMATTR') {
      for (const pair of om.pairs) {
        if (
          pair.key.kind === 'OMS' &&
          pair.key.cd === SHEET_CD &&
          pair.key.name === 'from' &&
          pair.value.kind === 'OMSTR' &&
          !stepIds.has(pair.value.text)
        ) {
          say('warning', om, `This card goes on from the step ${pair.value.text}, which is not on the sheet.`, om.id);
        }
      }
    }
  }
  return found;
}

/* a circle of references between the ids of objects, where there is one */
function circleOf(edges: ReadonlyMap<string, readonly string[]>): string[] | undefined {
  const state = new Map<string, 'open' | 'done'>();
  const path: string[] = [];
  const visit = (id: string): string[] | undefined => {
    if (state.get(id) === 'done') {
      return undefined;
    }
    if (state.get(id) === 'open') {
      return [...path.slice(path.indexOf(id)), id];
    }
    state.set(id, 'open');
    path.push(id);
    for (const next of edges.get(id) ?? []) {
      const found = visit(next);
      if (found) {
        return found;
      }
    }
    path.pop();
    state.set(id, 'done');
    return undefined;
  };
  for (const id of edges.keys()) {
    const found = visit(id);
    if (found) {
      return found;
    }
  }
  return undefined;
}
