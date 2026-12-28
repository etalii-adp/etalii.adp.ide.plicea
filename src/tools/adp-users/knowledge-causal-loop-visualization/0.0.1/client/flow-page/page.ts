/* The visualization of a causal loop diagram: its flow page (etalii.adp specs 074 and 082), the one self-contained web
   page that animates the diagram as flows of influence, as the desktop host and Visual Studio Code write it. The page
   is the template (template.ts) with the diagram's title and data written in at its two markers; what it reads is
   what flowPage of etalii.adp.ide.vscode writes, made of this tool's document:

   - `v`, each variable as [id, label, x, y, start, push, inspect], placed by its middle as the diagram shows it,
     spread further apart, as the page draws a variable larger; start is the external pressure the variable begins
     with and inspect what is better for it, as its Inspection says;
   - `l`, each link as [from, to, sign, delayed, note, weight, flipped], flipped where it bends to its right;
   - `o`, each loop as [id, name, [member ids], x, y], where x and y are where the diagram places its mark, as the
     page draws it: only the loops the user configured, those that say which cycle they are and whose arrows close
     it; a cycle of the arrows that no loop says it is, is not shown, and a diagram whose loops say none shows none;
   - `c`, the ids of the variables the chart follows, those in the most loops first;
   - `s`, each scenario of the diagram as [id, name, selected, [[variable, pressure, impact], ...], state]: the
     overwrites of the values the variables start with and of the factor their outgoing influence is multiplied with,
     and which variables, arrows and loops are there as the scenario has them, of which the one selected is what the
     page begins with; `n`, the state of None, the diagram itself; and `p`, the page's settings, at their defaults.

   The variables, arrows and loops are those of the diagram and every one any scenario adds (everythingOf), laid out
   once; a state says of each, in the order of `v`, `l` and `o`, whether it is there (1 or 0), and of each arrow its
   sign (1, -1, or 0 where it is not there) and whether it comes late. A diagram without scenarios has no states. */
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import {
  effectiveOf,
  everythingOf,
  laidOut,
  loopState,
  type CausalLoopDocument,
} from '../../../../knowledge-causal-loop/0.0.1/public';
import { TEMPLATE } from './template';
import { nth, present } from '../../../../../../core/platform/present';

/* where the page's title and heading are written, HTML-escaped, and where its data is */
const TITLE_MARKER = '/*FLOW_PAGE_TITLE*/';
const DATA_MARKER = '/*FLOW_PAGE_DATA*/';
/* how much further apart the variables are on the page than on the canvas, where they are larger */
const SPREAD = 1.6;
/* how many variables the chart follows */
const SERIES = 7;
/* the page's settings, as a diagram that states none has them */
const SETTINGS = '{"delayLength":5,"density":3,"heatmap":"backlog","inertia":1.2,"speed":1,"strength":3}';

/* a diagram as the page needs it laid out: the middle of each variable, and the side each arrow bends to */
export interface FlowLayout {
  middles: ReadonlyArray<{ x: number; y: number }>;
  sides: ReadonlyArray<1 | -1 | undefined>;
}

/* a diagram laid out as the page shows it: with every variable and arrow any of its scenarios adds */
export function flowLayout(doc: DeepReadonly<CausalLoopDocument>): FlowLayout {
  const { boxes, arrows } = laidOut(everythingOf(doc));
  return { middles: boxes.map(box => ({ x: box.x, y: box.y })), sides: arrows.map(drawn => drawn?.side) };
}

const two = (value: number): string => String(value).padStart(2, '0');

/* the name of a page made at a moment, in local time: `NAME {yyyy-mm-dd hh.mm}.html` (spec 074, FR-004) */
export const pageName = (stem: string, moment: Date): string =>
  `${stem} {${String(moment.getFullYear()).padStart(4, '0')}-${two(moment.getMonth() + 1)}-${two(moment.getDate())} ${two(moment.getHours())}.${two(moment.getMinutes())}}.html`;

/* a number as the page holds it: never with an exponent */
export function numberText(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  if (Object.is(value, -0)) {
    return '-0';
  }
  const shortest = String(value);
  const exponent = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(shortest);
  if (!exponent) {
    return shortest;
  }
  const [, sign, lead, rest = '', power] = exponent;
  const digits = lead + rest;
  const point = 1 + Number(power);
  if (point <= 0) {
    return `${sign}0.${'0'.repeat(-point)}${digits}`;
  }
  if (point >= digits.length) {
    return `${sign}${digits}${'0'.repeat(point - digits.length)}`;
  }
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

/* a text as a JSON string that is safe inside a script element: <, >, & and the two line separators JavaScript reads
   as line endings are written as \uXXXX */
export function jsonText(text: string): string {
  let written = '"';
  for (const c of text) {
    const code = present(c.codePointAt(0), 'c.codePointAt(0)');
    if (c === '"') {
      written += '\\"';
    } else if (c === '\\') {
      written += '\\\\';
    } else if (c === '<' || c === '>' || c === '&' || code === 0x2028 || code === 0x2029 || code < 0x20) {
      written += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      written += c;
    }
  }
  return `${written}"`;
}

/* a text as HTML text, for the page's title and heading */
export const htmlEscaped = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

/* the loops the page shows: only those the user configured, the loops of the diagram that say which cycle they are and
   whose arrows close it, each with where the diagram places its mark as the page draws it; the cycles of the arrows
   that no loop says it is are not shown */
type Loop = readonly [id: string, name: string, members: readonly number[], x: number, y: number, key?: string];

function loopsOf(doc: DeepReadonly<CausalLoopDocument>): Loop[] {
  /* a loop is called by its type and its count among the loops of that type, R1, B1, R2, as the page shows it */
  const counted = { R: 0, B: 0 };
  /* where the diagram places the mark of a loop, as the page draws it: the variables are spread further apart, and
     the mark goes with them */
  const placed = (loop: { x: number; y: number }): [number, number] => [
    Math.round(loop.x * SPREAD),
    Math.round(loop.y * SPREAD),
  ];
  return doc.loops.flatMap((loop, at) => {
    const state = loopState(doc, at);
    if (!state.places || !state.links) {
      return [];
    }
    const [x, y] = placed(loop);
    return [[`${loop.type}${++counted[loop.type]}`, loop.name, state.places, x, y, loop.id] as Loop];
  });
}

/* the page's data, as one line of JSON whose keys are in one order */
export function flowData(given: DeepReadonly<CausalLoopDocument>, layout: FlowLayout): string {
  /* the diagram with every variable, arrow and loop any scenario adds, which the page shows as each has them */
  const doc = everythingOf(given);
  const id = (at: number): string => jsonText(`v${at}`);
  const place = (variableId: string): number => doc.variables.findIndex(one => one.id === variableId);
  const variables = doc.variables.map((variable, at) => {
    const middle = layout.middles[at] ?? { x: variable.x, y: variable.y };
    /* the external pressure the variable begins with, and what is better for it as its Inspection says */
    const start =
      variable.pressure !== undefined && variable.pressure >= 0 && variable.pressure <= 1 ? variable.pressure : 0.5;
    return `[${id(at)},${jsonText(variable.name)},${numberText(Math.round(middle.x * SPREAD))},${numberText(Math.round(middle.y * SPREAD))},${numberText(start)},0,${jsonText(variable.inspect ?? 'neutral')}]`;
  });
  const drawn = doc.links.flatMap((link, at) => (doc.variables[link.from] && doc.variables[link.to] ? [at] : []));
  const links = drawn.map(at => {
    const link = nth(doc.links, at);
    return `[${id(link.from)},${id(link.to)},${link.sign === '-' ? -1 : 1},${link.delay ? 1 : 0},"",1,${layout.sides[at] === -1 ? 1 : 0}]`;
  });
  const loops = loopsOf(doc);
  const inLoops = new Map<number, number>();
  for (const [, , members] of loops) {
    for (const member of members) {
      inLoops.set(member, (inLoops.get(member) ?? 0) + 1);
    }
  }
  const chart = doc.variables
    .map((_, at) => at)
    .sort((a, b) => (inLoops.get(b) ?? 0) - (inLoops.get(a) ?? 0))
    .slice(0, SERIES)
    .map(id);
  const loopTexts = loops.map(
    ([loop, name, members, x, y]) =>
      `[${jsonText(loop)},${jsonText(name)},[${members.map(id).join(',')}],${numberText(x)},${numberText(y)}]`,
  );
  /* which variables, arrows and loops are there as a scenario, or None, has them, and how each arrow is */
  const keyOf = (from: string | undefined, to: string | undefined): string | undefined =>
    from && to ? `${from}>${to}` : undefined;
  const stateOf = (scenario: string | undefined): string => {
    const shown = effectiveOf({ ...given, scenario });
    const there = new Set(shown.variables.map(variable => variable.id));
    const arrows = new Map(
      shown.links.map(link => [
        keyOf(shown.variables[link.from]?.id, shown.variables[link.to]?.id) ?? '',
        `[${link.sign === '-' ? -1 : 1},${link.delay ? 1 : 0}]`,
      ]),
    );
    const marked = new Set(shown.loops.map(loop => loop.id));
    const v = doc.variables.map((variable, at) =>
      variable.id ? (there.has(variable.id) ? 1 : 0) : at < given.variables.length ? 1 : 0,
    );
    const l = drawn.map(at => {
      const link = nth(doc.links, at);
      const key = keyOf(doc.variables[link.from]?.id, doc.variables[link.to]?.id);
      if (key) {
        return arrows.get(key) ?? '[0,0]';
      }
      return at < given.links.length ? `[${link.sign === '-' ? -1 : 1},${link.delay ? 1 : 0}]` : '[0,0]';
    });
    const o = loops.map(loop => (loop[5] === undefined || marked.has(loop[5]) ? 1 : 0));
    return `{"l":[${l.join(',')}],"o":[${o.join(',')}],"v":[${v.join(',')}]}`;
  };
  /* the scenarios of the diagram, each naming the variables its overwrites are of by the page's ids of them */
  const scenarios = (given.scenarios ?? []).map(scenario => {
    const values = (scenario.values ?? [])
      .filter(one => place(one.variable) >= 0)
      .map(
        one =>
          `[${id(place(one.variable))},${one.pressure !== undefined ? numberText(one.pressure) : 'null'},${one.impact !== undefined ? numberText(one.impact) : 'null'}]`,
      );
    return `[${jsonText(scenario.id ?? '')},${jsonText(scenario.name)},${given.scenario && given.scenario === scenario.id ? 1 : 0},[${values.join(',')}],${stateOf(scenario.id)}]`;
  });
  const none = scenarios.length ? `"n":${stateOf(undefined)},` : '';
  return `{"c":[${chart.join(',')}],"l":[${links.join(',')}],${none}"o":[${loopTexts.join(',')}],"p":${SETTINGS},"s":[${scenarios.join(',')}],"v":[${variables.join(',')}]}`;
}

/* the flow page of a diagram, titled by the name of its item */
export function flowPage(doc: DeepReadonly<CausalLoopDocument>, layout: FlowLayout, title: string): string {
  const written = flowData(doc, layout);
  let page = '';
  let rest = TEMPLATE;
  for (;;) {
    const marks = [TITLE_MARKER, DATA_MARKER]
      .map(marker => ({ marker, at: rest.indexOf(marker) }))
      .filter(mark => mark.at >= 0)
      .sort((a, b) => a.at - b.at);
    const [first] = marks;
    if (!first) {
      break;
    }
    const { marker, at } = first;
    page += rest.slice(0, at) + (marker === TITLE_MARKER ? htmlEscaped(title) : written);
    rest = rest.slice(at + marker.length);
  }
  return page + rest;
}

/* the flow page of a diagram, and the name it is saved by */
export function visualization(
  doc: DeepReadonly<CausalLoopDocument>,
  name: string,
  moment = new Date(),
): { file: string; page: string } {
  const page = flowPage(doc, flowLayout(doc), name);
  return { file: pageName(name.replace(/\.cld$/i, ''), moment), page };
}
