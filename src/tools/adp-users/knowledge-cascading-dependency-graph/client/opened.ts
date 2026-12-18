/* The cascading dependency graph as the document area opens it: its diagram, what the Toolbox adds, what can be
   selected and taken away at once, and the Properties of an element and of a dependency. The Properties of an element
   hold its name, its state and why it is in it, its knockout threshold and its warning threshold as sliders (the
   warning may be none), and whether it is critical. The Properties of a dependency, and of several things selected at
   once of which some are dependencies, hold the route of their lines. */
import { Cascading, WAYS } from './opened.tsx';
import type { CascadingDocument, CascadingRoute } from '../document';
import {
  addDependency,
  addElement,
  addElementAt,
  attached,
  elementAt,
  elementsOf,
  placeForNew,
  removeElements,
  rename,
  setCritical,
  setKnockout,
  setRoute,
  setWarning,
  turn,
  whyNotDependency,
} from './operations';
import { cascade, STATES, whySaid } from './cascade';
import { LEAST, MOST, ROUTES, STRAIGHT } from '../disk/values';
import {
  choice,
  type DeepReadonly,
  removes,
  slid,
  typed,
  type Choice,
  type PropField,
  type Sheets,
  toolBy,
  type Tool,
  type Point,
} from '../../../../core/client/common/tool/kit';
import { laidOut } from './layout';

/* a tick of the Properties */
const ticked = (value: boolean, set: (on: boolean) => void, locked: boolean): PropField => ({
  field: value ? 'true' : '',
  tick: true,
  lock: locked,
  set: on => set(!!on),
});

/* what each route of a dependency's line is called */
const ROUTE_NAMES: Record<CascadingRoute, string> = {
  straight: 'Straight',
  curve: 'Curve',
  angled: 'Angled',
  rounded: 'Rounded',
};

/* the row of the route of the lines of some dependencies: their route where they have one, none where they differ */
function routeRow(
  doc: DeepReadonly<CascadingDocument>,
  places: number[],
  change: Sheets<CascadingDocument>['change'],
  locked: boolean,
): PropField {
  const routes = new Set(places.map(at => doc.dependencies[at]?.route ?? STRAIGHT));
  return choice(
    routes.size === 1 ? [...routes][0] : '',
    ROUTES.map(route => [route, ROUTE_NAMES[route]] as const),
    value => void change(doc => void setRoute(doc, places, value as CascadingRoute)),
    locked,
  );
}

/* the warning threshold an element gets when a warning is turned on: halfway between its knockout threshold and all
   of its inputs healthy */
const warningFor = (knockout: number): number => Math.round((knockout + 100) / 2);

export const view: Tool = toolBy(host =>
  host.shell.editor<CascadingDocument>({
    View: given =>
      Cascading({
        ...given,
        together: {
          offer: () => host.collaboration.offer(given.item),
          presence: () => host.collaboration.presence(given.item),
          watch: changed => host.collaboration.watch(given.item, changed),
          report: what => host.collaboration.report(given.item, what),
          follow: id => host.collaboration.follow(given.item, id),
        },
      }),
    empty: () => ({ elements: [], dependencies: [] }),
    offers: [
      {
        title: 'Cascading dependency graph',
        entries: [{ id: 'element', label: 'Element', icon: 'cascade', colour: 'red' }],
      },
    ],
    ways: WAYS,
    selection: {
      all: doc => elementsOf(doc),
      remove: (doc, elements) => void removeElements(doc, elements),
      /* the route of the lines of the dependencies among what is selected */
      several: (doc, elements, { change, locked }) => {
        const places = elements.filter(one => one.startsWith('d.')).map(one => Number(one.slice(2)));
        return places.length
          ? [
              [
                `Line${places.length === 1 ? '' : `s of ${places.length} dependencies`}`,
                [['Route', routeRow(doc, places, change, locked)]],
              ],
            ]
          : [];
      },
    },
    /* What is dropped goes where it was dropped, its middle at the point. Otherwise it goes to the right of the element
       that is marked, and under every element where none is. */
    add: (doc, { at, picked }) => {
      if (at) return addElementAt(doc, placeAt(doc, at));
      const marked = picked?.startsWith('e.') ? Number(picked.slice(2)) : undefined;
      const place = placeForNew(doc, marked);
      return addElement(doc, place.x, place.y);
    },
    sheet: (doc, element, sheets: Sheets<CascadingDocument>) => {
      const { change, locked } = sheets;
      const [what, place] = element.split('.');
      const at = Number(place);
      const named = (id: string): string => doc.elements[elementAt(doc, id)]?.name ?? `${id} (no such element)`;
      if (what === 'd') {
        const dependency = doc.dependencies[at];
        if (!dependency) return null;
        return {
          icon: 'relation',
          title: `${named(dependency.from)} → ${named(dependency.to)}`,
          subtitle: 'Dependency',
          groups: [
            [
              'Dependency',
              [
                ['Input', named(dependency.from)],
                ['Depends on it', named(dependency.to)],
                ['In', sheets.item.name],
              ],
            ],
            ['Line', [['Route', routeRow(doc, [at], change, locked)]]],
            !locked && [
              'Change',
              [
                ['', { action: 'Turn round', icon: 'relation', run: () => void change(doc => void turn(doc, at)) }],
                [
                  '',
                  {
                    action: 'Remove dependency',
                    icon: 'x',
                    run: () => void change(doc => void removeElements(doc, [element]), ''),
                  },
                ],
              ],
            ],
          ],
        };
      }
      const node = doc.elements[at];
      if (what !== 'e' || !node) return null;
      const worked = cascade(doc).get(node.id) ?? { state: 'green' as const, inputs: 0, red: 0 };
      const others = doc.elements.flatMap((other, place) =>
        place !== at && elementAt(doc, other.id) === place ? [[other.id, other.name] as Choice] : [],
      );
      const inputs = doc.dependencies.filter(one => one.to === node.id).map(one => one.from);
      const dependents = doc.dependencies.filter(one => one.from === node.id).map(one => one.to);
      const going = attached(doc, at).length;
      return {
        icon: 'cascade',
        colour: STATES[worked.state].colour,
        title: node.name,
        subtitle: `${STATES[worked.state].label}${node.critical ? ', critical' : ''}`,
        groups: [
          [
            'Element',
            [
              ['Name', typed(node.name, name => void change(doc => void rename(doc, at, name)), locked)],
              ['State', `${STATES[worked.state].label}: ${whySaid(node, worked)}`],
              ['In', sheets.item.name],
            ],
          ],
          [
            'Cascade',
            [
              ['Critical', ticked(!!node.critical, on => void change(doc => void setCritical(doc, at, on)), locked)],
              [
                'Knockout threshold',
                slid(
                  node.knockout,
                  LEAST,
                  MOST,
                  1,
                  value => void change(doc => void setKnockout(doc, at, value)),
                  locked,
                ),
              ],
              [
                'Warning',
                ticked(
                  node.warning !== undefined,
                  on => void change(doc => void setWarning(doc, at, on ? warningFor(doc.elements[at].knockout) : null)),
                  locked,
                ),
              ],
              node.warning !== undefined
                ? [
                    'Warning threshold',
                    slid(
                      node.warning,
                      LEAST,
                      MOST,
                      1,
                      value => void change(doc => void setWarning(doc, at, value)),
                      locked,
                    ),
                  ]
                : ['Warning threshold', 'None'],
            ],
          ],
          [
            'Dependencies',
            [
              [
                'Inputs',
                {
                  many: others.filter(([id]) => inputs.includes(id)),
                  options: others.filter(([id]) => !inputs.includes(id) && !whyNotDependency(doc, id, node.id)),
                  add: id => void change(doc => void addDependency(doc, elementAt(doc, id), at)),
                  remove: id =>
                    void change(doc => {
                      doc.dependencies = doc.dependencies.filter(one => !(one.from === id && one.to === node.id));
                    }),
                  lock: locked,
                },
              ],
              [
                'Depended on by',
                {
                  many: others.filter(([id]) => dependents.includes(id)),
                  options: others.filter(([id]) => !dependents.includes(id) && !whyNotDependency(doc, node.id, id)),
                  add: id => void change(doc => void addDependency(doc, at, elementAt(doc, id))),
                  remove: id =>
                    void change(doc => {
                      doc.dependencies = doc.dependencies.filter(one => !(one.from === node.id && one.to === id));
                    }),
                  lock: locked,
                },
              ],
            ],
          ],
          removes(
            going ? `element and its ${going === 1 ? 'dependency' : `${going} dependencies`}` : 'element',
            () => void change(doc => void removeElements(doc, [element]), ''),
            locked,
          ),
        ],
      };
    },
  }),
);

/* where the document places a point of the graph as it shows */
export const placeAt = (doc: DeepReadonly<CascadingDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: Math.round(at.y - moved.y) };
};
