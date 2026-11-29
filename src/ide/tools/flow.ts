/* Diagram: data pipelines and release pipelines. */
import { h } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { KINDS, WORD } from '../kinds';
import { inspect } from '../open';
import { act, project } from '../storage';
import { offerFor, offers } from '../toolbox';
import type { FlowDocument, Item, Point, StepType } from '../types';
import { Flow, GRID, TYPE_COLOURS } from './flow.tsx';
import { edit, waiting, type Tool } from './shared';

/* the step that was clicked, by its place; a diagram that is drawn afresh starts with none */
let picked = -1;

/* the types of step a pipeline has: those of a release, or those of data */
const typesOf = (item: Item): StepType[] =>
  item.kind === 'release' ? ['Stage', 'Gate', 'Deploy', 'Test'] : ['Source', 'Transform', 'Validate', 'Map', 'Sink'];

/* draws the diagram of an item, or that its document is on its way */
function paint(area: HTMLElement, item: Item): void {
  const doc = project.content.doc<FlowDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
    return;
  }
  draw(
    area,
    h(Flow, {
      key: item.id,
      item,
      doc,
      picked,
      run: () => {
        void act(project.status.run(item));
      },
      pick: step => pick(area, item, step),
    }),
  );
}

/* marks a step and shows it in the Properties, as a click on it does */
function pick(area: HTMLElement, item: Item, step: number): void {
  const node = project.content.doc<FlowDocument>(item)?.nodes[step];
  if (!node) return;
  picked = step;
  paint(area, item);
  inspect({
    icon: 'flow',
    title: node.n,
    subtitle: node.t + ' step',
    groups: [
      [
        'Step',
        [
          ['Name', node.n],
          ['Type', node.t],
          ['In', item.name],
        ],
      ],
      [
        'Behaviour',
        [
          ['On error', node.t === 'Gate' ? 'Stop the release' : 'Quarantine the record'],
          ['Retries', '3'],
          ['Timeout', '5 min'],
        ],
      ],
      node.f === 'err' && [
        'Problem',
        [['Error', project.status.problems.find(problem => problem.item === item)?.message || '', 1]],
      ],
      node.f === 'new' && ['Git', [['Status', 'Added, not committed']]],
    ],
  });
}

/* Adds a step of a type and selects it. Dropped at a point of the page, it goes to the place of the diagram's grid
   under that point, or the next free one below it; without a point it goes behind the last step, with a line from that
   step to it. */
function add(area: HTMLElement, item: Item, type: StepType, at?: Point): Promise<void> {
  let made = -1;
  return edit<FlowDocument>(item, { nodes: [], edges: [] }, doc => {
    const taken = (column: number, row: number): boolean => doc.nodes.some(node => node.x === column && node.y === row);
    const last = doc.nodes.length - 1;
    const onto = $maybe('.dg', area) ?? $maybe('.surf', area);
    let column = last < 0 ? 0 : Math.max(...doc.nodes.map(node => node.x)) + 1;
    let row = last < 0 ? 0 : doc.nodes[last].y;
    if (at && onto) {
      const rect = onto.getBoundingClientRect();
      column = Math.max(0, Math.round((at.x - rect.left - GRID.margin - GRID.stepWidth / 2) / GRID.columnWidth));
      row = Math.max(0, Math.round((at.y - rect.top - GRID.margin - GRID.stepHeight / 2) / GRID.rowHeight));
    }
    while (taken(column, row)) row++;
    made = doc.nodes.push({ n: 'New ' + type.toLowerCase(), t: type, x: column, y: row, f: 'new' }) - 1;
    if (!at && last >= 0) doc.edges.push([last, made]);
  }).then(() => {
    /* the diagram may have given way to something else by now */
    if (made < 0 || !$maybe('.dg,.surf', area) || project.content.doc<FlowDocument>(item)?.nodes[made]?.t !== type)
      return;
    pick(area, item, made);
    $maybe(`[data-el="${made}"]`, area)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}

export const flowTool: Tool = (area, item) => {
  picked = -1;
  const tool = KINDS[item.kind].tool;
  offers(
    offerFor(
      item,
      tool ? WORD[tool] : '',
      'the diagram',
      [
        {
          title: 'Steps',
          entries: typesOf(item).map(type => ({ id: type, label: type, colour: TYPE_COLOURS[type], square: true })),
        },
      ],
      (entry, at) => add(area, item, entry as StepType, at),
    ),
  );
  paint(area, item);
};
