/* A causal loop diagram as what is shared of it, and back. */
import type { LoopsDocument, LoopsObject, LoopsShared } from './objects';
import {
  ID,
  MOST_MEMBERS,
  addedBy,
  changesOf,
  isScenarioLinks,
  isScenarioLoops,
  isScenarioVariables,
  lineOfLoops,
  linkId,
  loopsOfLine,
  newLoopsId,
} from './loops-of-line';
import type { Lines } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { nth, present } from '../../../../../../core/platform/present';

/* The objects that are in the diagram: a link whose variable another took away while it was added is in it no more,
   at the host and at every guest alike; a scenario's overwrite of a variable that is gone goes with it, and only the
   first scenario said selected stays selected. */
export function settledLoops(document: LoopsShared): LoopsShared {
  const variables = new Set(document.objects.filter(object => object.t === 'v').map(object => object.id));
  const kept = document.objects.filter(
    object => object.t !== 'l' || (variables.has(object.from) && variables.has(object.to)),
  );
  let changed = kept.length !== document.objects.length;
  let picked = false;
  const objects = kept.flatMap((object): LoopsObject[] => {
    if (object.t !== 's') {
      return [object];
    }
    const added = new Set(addedBy(object));
    const values = object.values?.filter(one => variables.has(one.variable) || added.has(one.variable));
    const selected = !!object.selected && !picked;
    if (object.selected) {
      picked = true;
    }
    if ((values?.length ?? 0) !== (object.values?.length ?? 0) || selected !== !!object.selected) {
      changed = true;
    }
    return [
      {
        id: object.id,
        t: 's',
        name: object.name,
        ...(values?.length ? { values } : {}),
        ...changesOf(object),
        ...(selected ? { selected: true as const } : {}),
      },
    ];
  });
  return changed ? { ...document, objects } : document;
}

export const LOOPS_LINES: Lines<LoopsObject> = {
  lineOf: lineOfLoops,
  objectOf: loopsOfLine,
  settled: settledLoops,
};

/* ---- the document, from the objects and back ---------------------------------------------------------------- */

/* the document of a causal loop diagram, made of its objects: the variables and loops in the order of their objects,
   each link naming its variables by their place, and the scenarios of which one is said selected */
export function loopsDocOf(shared: LoopsShared): LoopsDocument {
  const variables = shared.objects.filter(object => object.t === 'v');
  const scenarios = shared.objects.filter(object => object.t === 's');
  const place = new Map(variables.map((variable, at) => [variable.id, at]));
  const selected = scenarios.find(object => object.selected);
  return {
    variables: variables.map(variable => ({
      id: variable.id,
      name: variable.name,
      x: variable.x,
      y: variable.y,
      ...(variable.link !== undefined ? { link: variable.link } : {}),
      ...(variable.inspect !== undefined ? { inspect: variable.inspect } : {}),
      ...(variable.pressure !== undefined ? { pressure: variable.pressure } : {}),
    })),
    links: shared.objects.flatMap(object =>
      object.t === 'l' && place.has(object.from) && place.has(object.to)
        ? [
            {
              from: present(place.get(object.from), 'place.get(object.from)'),
              to: present(place.get(object.to), 'place.get(object.to)'),
              sign: object.sign,
              ...(object.delay ? { delay: true } : {}),
              ...(object.flipped ? { flipped: true } : {}),
            },
          ]
        : [],
    ),
    loops: shared.objects.flatMap(object =>
      object.t === 'o'
        ? [
            {
              id: object.id,
              name: object.name,
              type: object.loop,
              x: object.x,
              y: object.y,
              ...(object.members ? { members: [...object.members] } : {}),
            },
          ]
        : [],
    ),
    ...(scenarios.length
      ? {
          scenarios: scenarios.map(object => ({
            id: object.id,
            name: object.name,
            ...(object.values ? { values: object.values.map(one => ({ ...one })) } : {}),
            ...changesOf(object),
          })),
        }
      : {}),
    ...(selected ? { scenario: selected.id } : {}),
  };
}

/* The objects of a document a person changed, keeping the ids they had before. A variable or a loop without an id, as
   one a person typed into the text, gets one: the id of one that was there before with the same name and is gone
   otherwise, or a new one; one whose id another has already gets a new one. A link between two variables that another
   link joins already, or one that names a variable that is not there, is left out. */
export function loopsSharedOf(doc: LoopsDocument, before?: LoopsShared): LoopsShared {
  const taken = new Set<string>();
  const named = new Set(
    [...doc.variables, ...doc.loops, ...(doc.scenarios ?? [])].flatMap(one => (one.id ? [one.id] : [])),
  );
  const unclaimed = (before?.objects ?? []).filter(object => object.t !== 'l' && !named.has(object.id)) as Array<
    Exclude<LoopsObject, { t: 'l' }>
  >;
  const was = new Set((before?.objects ?? []).map(object => object.id));
  const idOf = (one: { id?: string; name: string }, t: 'v' | 'o' | 's'): string => {
    if (one.id && ID.test(one.id) && !taken.has(one.id)) {
      return one.id;
    }
    const same = unclaimed.findIndex(object => object.t === t && object.name === one.name && !taken.has(object.id));
    if (same >= 0) {
      return nth(unclaimed.splice(same, 1), 0).id;
    }
    let id = newLoopsId();
    while (taken.has(id) || was.has(id)) {
      id = newLoopsId();
    }
    return id;
  };
  const objects: LoopsObject[] = [];
  const ids = doc.variables.map(variable => {
    const id = idOf(variable, 'v');
    taken.add(id);
    objects.push({
      id,
      t: 'v',
      name: variable.name,
      x: variable.x,
      y: variable.y,
      ...(variable.link !== undefined ? { link: variable.link } : {}),
      ...(variable.inspect !== undefined ? { inspect: variable.inspect } : {}),
      ...(variable.pressure !== undefined ? { pressure: variable.pressure } : {}),
    });
    return id;
  });
  const joined = new Set<string>();
  for (const link of doc.links) {
    const [from, to] = [ids[link.from], ids[link.to]];
    if (!from || !to || from === to || joined.has(linkId(from, to))) {
      continue;
    }
    joined.add(linkId(from, to));
    objects.push({
      id: linkId(from, to),
      t: 'l',
      from,
      to,
      sign: link.sign,
      ...(link.delay ? { delay: true } : {}),
      ...(link.flipped ? { flipped: true } : {}),
    });
  }
  for (const loop of doc.loops) {
    const id = idOf(loop, 'o');
    taken.add(id);
    const members = loop.members?.filter(member => ID.test(member)).slice(0, MOST_MEMBERS);
    objects.push({
      id,
      t: 'o',
      name: loop.name,
      loop: loop.type,
      x: loop.x,
      y: loop.y,
      ...(members ? { members } : {}),
    });
  }
  /* the scenarios, of which the one that is selected is said selected; an overwrite of a variable that the document
     has no more is left out */
  const held = new Set(ids);
  for (const scenario of doc.scenarios ?? []) {
    const id = idOf(scenario, 's');
    taken.add(id);
    const added = new Set(addedBy(scenario));
    const values = scenario.values
      ?.filter(one => typeof one.variable === 'string' && (held.has(one.variable) || added.has(one.variable)))
      .map(one => ({
        variable: one.variable,
        ...(one.pressure !== undefined && one.pressure >= 0 && one.pressure <= 1 ? { pressure: one.pressure } : {}),
        ...(one.impact !== undefined && Number.isFinite(one.impact) ? { impact: one.impact } : {}),
      }));
    objects.push({
      id,
      t: 's',
      name: scenario.name,
      ...(values?.length ? { values } : {}),
      ...changesOf({
        variables: isScenarioVariables(scenario.variables) ? scenario.variables : undefined,
        links: isScenarioLinks(scenario.links) ? scenario.links : undefined,
        loops: isScenarioLoops(scenario.loops) ? scenario.loops : undefined,
      }),
      ...(scenario.id && scenario.id === doc.scenario ? { selected: true as const } : {}),
    });
  }
  return { objects };
}

/* whether a document has a variable, a loop or a scenario without an id, or two of one id, which a collaboration
   gives one before it shares it */
export function loopsNeedIds(doc: LoopsDocument): boolean {
  const seen = new Set<string>();
  return [...doc.variables, ...doc.loops, ...(doc.scenarios ?? [])].some(one => {
    if (!one.id || !ID.test(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}
