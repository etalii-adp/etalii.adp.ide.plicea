/* The visualization of a causal loop diagram: its flow page (etalii.adp specs 074 and 082), the one self-contained web
   page that animates the diagram as flows of influence, as the desktop host and Visual Studio Code write it. The page
   is the template (template.ts) with the diagram's title and data written in at its two markers; what it reads is
   what flowPage of etalii.adp.ide.vscode writes, made of this tool's document:

   - `v`, each variable as [id, label, x, y, start, push, inspect], placed by its middle as the diagram shows it,
     spread further apart, as the page draws a variable larger; start is the external pressure the variable begins
     with and inspect what is better for it, as its Inspection says;
   - `l`, each link as [from, to, sign, delayed, note, weight, flipped], flipped where it bends to its right;
   - `o`, each loop as [id, name, [member ids], x, y], where x and y are where the diagram places its mark, as the
     page draws it: the loops that say which cycle they are and whose arrows close it, or, where none does, every
     cycle the arrows make, named by their type and counted per type, and without a place of their own;
   - `c`, the ids of the variables the chart follows, those in the most loops first;
   - `s`, each scenario of the diagram as [id, name, selected, [[variable, pressure, impact], ...]]: the overwrites
     of the values the variables start with and of the factor their outgoing influence is multiplied with, of which
     the one selected is what the page begins with; and `p`, the page's settings, at their defaults. */
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { CausalLoopDocument } from '../../../knowledge-causal-loop/public';
import { cyclesOf, cycleName, loopState, typeOfCycle, type Cycle } from '../../../knowledge-causal-loop/client/public';
import { TEMPLATE } from './template';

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
  middles: readonly { x: number; y: number }[];
  sides: readonly (1 | -1 | undefined)[];
}

const two = (value: number): string => String(value).padStart(2, '0');

/* the name of a page made at a moment, in local time: `NAME {yyyy-mm-dd hh.mm}.html` (spec 074, FR-004) */
export const pageName = (stem: string, moment: Date): string =>
  `${stem} {${String(moment.getFullYear()).padStart(4, '0')}-${two(moment.getMonth() + 1)}-${two(moment.getDate())} ${two(moment.getHours())}.${two(moment.getMinutes())}}.html`;

/* a number as the page holds it: never with an exponent */
export function numberText(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Object.is(value, -0)) return '-0';
  const shortest = String(value);
  const exponent = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(shortest);
  if (!exponent) return shortest;
  const [, sign, lead, rest = '', power] = exponent;
  const digits = lead + rest;
  const point = 1 + Number(power);
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return `${sign}${digits}${'0'.repeat(point - digits.length)}`;
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

/* a text as a JSON string that is safe inside a script element: <, >, & and the two line separators JavaScript reads
   as line endings are written as \uXXXX */
export function jsonText(text: string): string {
  let written = '"';
  for (const c of text) {
    const code = c.codePointAt(0)!;
    if (c === '"') written += '\\"';
    else if (c === '\\') written += '\\\\';
    else if (c === '<' || c === '>' || c === '&' || code === 0x2028 || code === 0x2029 || code < 0x20)
      written += `\\u${code.toString(16).padStart(4, '0')}`;
    else written += c;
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

/* the loops the page shows: the loops of the diagram whose arrows close them, each with where the diagram places its
   mark as the page draws it, or every cycle where none does, without a place of its own */
type Loop = readonly [id: string, name: string, members: readonly number[], x?: number, y?: number];

function loopsOf(doc: DeepReadonly<CausalLoopDocument>): Loop[] {
  /* a loop is called by its type and its count among the loops of that type, R1, B1, R2, as the page shows it */
  const counted = { R: 0, B: 0 };
  /* where the diagram places the mark of a loop, as the page draws it: the variables are spread further apart, and
     the mark goes with them */
  const placed = (loop: { x: number; y: number }): [number, number] => [
    Math.round(loop.x * SPREAD),
    Math.round(loop.y * SPREAD),
  ];
  const stated: Loop[] = doc.loops.flatMap((loop, at) => {
    const state = loopState(doc, at);
    if (!state.places || !state.links) return [];
    const [x, y] = placed(loop);
    return [[`${loop.type}${++counted[loop.type]}`, loop.name, state.places, x, y] as Loop];
  });
  if (stated.length) return stated;
  return cyclesOf(doc).map((cycle: Cycle): Loop => {
    const type = typeOfCycle(doc, cycle);
    return [`${type}${++counted[type]}`, cycleName(doc, cycle), cycle];
  });
}

/* the page's data, as one line of JSON whose keys are in one order */
export function flowData(doc: DeepReadonly<CausalLoopDocument>, layout: FlowLayout): string {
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
    const link = doc.links[at];
    return `[${id(link.from)},${id(link.to)},${link.sign === '-' ? -1 : 1},${link.delay ? 1 : 0},"",1,${layout.sides[at] === -1 ? 1 : 0}]`;
  });
  const loops = loopsOf(doc);
  const inLoops = new Map<number, number>();
  for (const [, , members] of loops) for (const member of members) inLoops.set(member, (inLoops.get(member) ?? 0) + 1);
  const chart = doc.variables
    .map((_, at) => at)
    .sort((a, b) => (inLoops.get(b) ?? 0) - (inLoops.get(a) ?? 0))
    .slice(0, SERIES)
    .map(id);
  const loopTexts = loops.map(
    ([loop, name, members, x, y]) =>
      `[${jsonText(loop)},${jsonText(name)},[${members.map(id).join(',')}]${x !== undefined && y !== undefined ? `,${numberText(x)},${numberText(y)}` : ''}]`,
  );
  /* the scenarios of the diagram, each naming the variables its overwrites are of by the page's ids of them */
  const scenarios = (doc.scenarios ?? []).map(scenario => {
    const values = (scenario.values ?? [])
      .filter(one => place(one.variable) >= 0)
      .map(
        one =>
          `[${id(place(one.variable))},${one.pressure !== undefined ? numberText(one.pressure) : 'null'},${one.impact !== undefined ? numberText(one.impact) : 'null'}]`,
      );
    return `[${jsonText(scenario.id ?? '')},${jsonText(scenario.name)},${doc.scenario && doc.scenario === scenario.id ? 1 : 0},[${values.join(',')}]]`;
  });
  return `{"c":[${chart.join(',')}],"l":[${links.join(',')}],"o":[${loopTexts.join(',')}],"p":${SETTINGS},"s":[${scenarios.join(',')}],"v":[${variables.join(',')}]}`;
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
    if (!marks.length) break;
    const [{ marker, at }] = marks;
    page += rest.slice(0, at) + (marker === TITLE_MARKER ? htmlEscaped(title) : written);
    rest = rest.slice(at + marker.length);
  }
  return page + rest;
}
