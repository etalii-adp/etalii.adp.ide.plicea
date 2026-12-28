/* The diagram of steps and the arrows between them, as a data pipeline and a release pipeline are: a building block a
   tool shows its items in (etalii.adp spec 110, FR-024), which reaches the page through the tool contract alone. The
   tool says which types of step it has. */
import { h } from 'preact';
import {
  $maybe,
  added,
  draw,
  onPlane,
  perView,
  type Item,
  type Point,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import type { FlowDocument, StepKind } from './document';
import { Flow } from './flow.tsx';
import { GRID, TYPE_COLOURS, type NameLabel } from './flow';
import { nth } from '../../../../../core/platform/present';

/* the step that was clicked, by its place, and the item it is of, for each view: a diagram of another item starts
   with none, and the same one drawn again, as once the storage told of a change, keeps it */
const views = perView(() => ({ picked: -1, pickedIn: '', label: undefined as NameLabel | undefined }));

/* draws the diagram of an item, or that its document is on its way */
function paint(area: HTMLElement, item: Item, host: ToolHost): void {
  const doc = host.hierarchy.doc<FlowDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  draw(
    area,
    h(Flow, {
      key: item.id,
      host,
      label: views(area).label,
      item,
      called: host.hierarchy.kind(item.kind).label,
      doc,
      picked: views(area).picked,
      run: () => void host.hierarchy.run(item),
      pick: step => {
        pick(area, item, host, step);
      },
      unpick: () => {
        if (views(area).picked < 0) {
          return;
        }
        views(area).picked = -1;
        paint(area, item, host);
        host.properties.uninspect(host.properties.inspected());
      },
      /* a right click on a step offers Link, with an item of another document (ide-links) */
      menu: (step, x, y) => {
        const node = doc?.nodes[step];
        const link = node && host.links.entry(item, node.id ?? `@s.${step}`, host.hierarchy.lockedWhy(item) ?? null);
        if (!link) {
          return;
        }
        pick(area, item, host, step);
        host.shell.menu([link], x, y);
      },
      up: host.shell.higher(item),
    }),
  );
}

/* marks a step and shows it in the Properties, as a click on it does */
function pick(area: HTMLElement, item: Item, host: ToolHost, step: number): void {
  const node = host.hierarchy.doc<FlowDocument>(item)?.nodes[step];
  if (!node) {
    return;
  }
  views(area).picked = step;
  paint(area, item, host);
  host.properties.inspect({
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
      node.f === 'new' && ['Git', [['Status', 'Added, not committed']]],
    ],
  });
}

/* Adds a step of a type and selects it. Dropped at a point of the page, it goes to the place of the diagram's grid
   under that point, or the next free one below it; without a point it goes behind the last step, with a line from that
   step to it. */
function add(area: HTMLElement, item: Item, host: ToolHost, type: StepKind, at?: Point): Promise<void> {
  let made = -1;
  return host.shell
    .edit<FlowDocument>(item, { nodes: [], edges: [] }, doc => {
      const taken = (column: number, row: number): boolean =>
        doc.nodes.some(node => node.x === column && node.y === row);
      const last = doc.nodes.length - 1;
      const onto = $maybe('.dg', area) ?? $maybe('.surf', area);
      let column = last < 0 ? 0 : Math.max(...doc.nodes.map(node => node.x)) + 1;
      let row = last < 0 ? 0 : nth(doc.nodes, last).y;
      if (at && onto) {
        const on = onPlane(onto, at);
        column = Math.max(0, Math.round((on.x - GRID.margin - GRID.stepWidth / 2) / GRID.columnWidth));
        row = Math.max(0, Math.round((on.y - GRID.margin - GRID.stepHeight / 2) / GRID.rowHeight));
      }
      while (taken(column, row)) {
        row++;
      }
      made = doc.nodes.push({ n: 'New ' + type.toLowerCase(), t: type, x: column, y: row, f: 'new' }) - 1;
      if (!at && last >= 0) {
        doc.edges.push([last, made]);
      }
    })
    .then(() => {
      added(area, '.dg,.surf', made, host.hierarchy.doc<FlowDocument>(item)?.nodes[made]?.t === type, step => {
        pick(area, item, host, step);
      });
    });
}

/* the diagram of steps, as a tool's view whose steps are of these types */
export const flow =
  ({ types, label }: { types: readonly StepKind[]; label?: NameLabel }): Tool =>
  (area, item, host) => {
    const view = views(area);
    /* the names of the steps, with the link icon after those that are linked where the tool gives a label (ide-links) */
    view.label = label;
    if (view.pickedIn !== item.id) {
      view.picked = -1;
    }
    view.pickedIn = item.id;
    host.toolbox.offers(
      item,
      'the diagram',
      [
        {
          title: 'Steps',
          entries: types.map(type => ({ id: type, label: type, colour: TYPE_COLOURS[type], square: true })),
        },
      ],
      (entry, at) => add(area, item, host, entry as StepKind, at),
    );
    paint(area, item, host);
  };
export type { FlowDocument, StepFlag, StepKind } from './document';
export type { NameLabel } from './flow';
