/* Diagram: data pipelines and release pipelines. */
import { h } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { K, WORD } from '../kinds';
import { inspect } from '../open';
import { act, project } from '../storage';
import { offerFor, offers } from '../toolbox';
import type { FlowDocument, Item, Point, StepType } from '../types';
import { Flow, GRID, TC } from './flow.tsx';
import { edit, waiting, type Tool } from './shared';

/* the step that was clicked, by its place; a diagram that is drawn afresh starts with none */
let picked = -1;

/* the types of step a pipeline has: those of a release, or those of data */
const typesOf = (x: Item): StepType[] =>
  x.kind === 'release' ? ['Stage', 'Gate', 'Deploy', 'Test'] : ['Source', 'Transform', 'Validate', 'Map', 'Sink'];

function paint(d: HTMLElement, x: Item): void {
  const doc = project.content.doc<FlowDocument>(x);
  if (doc === undefined) {
    waiting(d, x);
    return;
  }
  draw(
    d,
    h(Flow, {
      key: x.id,
      item: x,
      doc,
      picked,
      run: () => {
        void act(project.status.run(x));
      },
      pick: step => pick(d, x, step),
    }),
  );
}

/* marks a step and shows it in the Properties, as a click on it does */
function pick(d: HTMLElement, x: Item, step: number): void {
  const o = project.content.doc<FlowDocument>(x)?.nodes[step];
  if (!o) return;
  picked = step;
  paint(d, x);
  inspect({
    icon: 'flow',
    title: o.n,
    sub: o.t + ' step',
    g: [
      [
        'Step',
        [
          ['Name', o.n],
          ['Type', o.t],
          ['In', x.name],
        ],
      ],
      [
        'Behaviour',
        [
          ['On error', o.t === 'Gate' ? 'Stop the release' : 'Quarantine the record'],
          ['Retries', '3'],
          ['Timeout', '5 min'],
        ],
      ],
      o.f === 'err' && ['Problem', [['Error', project.status.problems.find(p => p.node === x)?.m || '', 1]]],
      o.f === 'new' && ['Git', [['Status', 'Added, not committed']]],
    ],
  });
}

/* Adds a step of a type and selects it. Dropped at a point of the page, it goes to the place of the diagram's grid under that point, or the next free one below it; without a point it goes behind the last step, with a line from that step to it. */
function add(d: HTMLElement, x: Item, type: StepType, at?: Point): Promise<void> {
  let made = -1;
  return edit<FlowDocument>(x, { nodes: [], edges: [] }, doc => {
    const taken = (cx: number, cy: number): boolean => doc.nodes.some(o => o.x === cx && o.y === cy);
    const last = doc.nodes.length - 1;
    const onto = $maybe('.dg', d) ?? $maybe('.surf', d);
    let cx = last < 0 ? 0 : Math.max(...doc.nodes.map(o => o.x)) + 1;
    let cy = last < 0 ? 0 : doc.nodes[last].y;
    if (at && onto) {
      const r = onto.getBoundingClientRect();
      cx = Math.max(0, Math.round((at.x - r.left - GRID.M - GRID.W / 2) / GRID.SX));
      cy = Math.max(0, Math.round((at.y - r.top - GRID.M - GRID.H / 2) / GRID.SY));
    }
    while (taken(cx, cy)) cy++;
    made = doc.nodes.push({ n: 'New ' + type.toLowerCase(), t: type, x: cx, y: cy, f: 'new' }) - 1;
    if (!at && last >= 0) doc.edges.push([last, made]);
  }).then(() => {
    /* the diagram may have given way to something else by now */
    if (made < 0 || !$maybe('.dg,.surf', d) || project.content.doc<FlowDocument>(x)?.nodes[made]?.t !== type) return;
    pick(d, x, made);
    $maybe(`[data-el="${made}"]`, d)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}

export const rFlow: Tool = (d, x) => {
  picked = -1;
  const tool = K[x.kind].tool;
  offers(
    offerFor(
      x,
      tool ? WORD[tool] : '',
      'the diagram',
      [{ title: 'Steps', entries: typesOf(x).map(t => ({ id: t, label: t, colour: TC[t], square: true })) }],
      (entry, at) => add(d, x, entry as StepType, at),
    ),
  );
  paint(d, x);
};
