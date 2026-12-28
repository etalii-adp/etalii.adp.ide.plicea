import {
  type Choice,
  type Diagram,
  type DiagramShown,
  type NamedControls,
  type PlaneBox,
  type Point,
  type Shown,
  type Together,
  type Tool,
  choice,
  namedControls,
  placesOf,
  removes,
  togetherOf,
  toolBy,
  typed,
  useDiagram,
  widthOf,
} from '../../../../../core/client/portal/tool/kit';
import { newShortGuid } from '../../../../../core/platform/ids';
import { followElements } from './follow';
import type { VNode } from 'preact';
import type { WardleyDocument } from '../document';
import { removeComponent, STAGES, stageOf } from './operations';
import { nth } from '../../../../../core/platform/present';

export { STAGES, stageOf };

/* the middle of each stage of evolution, which a component that is given a stage goes to */
const MIDDLES: Choice[] = STAGES.map((stage, i) => [String(i / 4 + 0.125), stage]);

const middleOf = (evolution: number): string => String(Math.min(3, Math.max(0, Math.floor(evolution * 4))) / 4 + 0.125);

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  Wardley,
}: {
  Wardley: (props: Shown<WardleyDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<WardleyDocument>({
      View: given => Wardley({ ...given, together: togetherOf(host, given.item) }),
      empty: () => ({ components: [], needs: [] }),
      follow: followElements,
      /* several can be selected: every component by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => doc.components.map((_, at) => String(at)),
        remove: removeComponents,
      },
      offers: [
        {
          title: 'Value chain',
          entries: [
            { id: 'component', label: 'Component', icon: 'wardley', colour: 'green' },
            { id: 'user', label: 'User', icon: 'user', colour: 'blue' },
          ],
        },
      ],
      /* what is dropped goes where it was dropped; otherwise a user goes to the top and a component under the marked one */
      add: (doc, { entry, at, picked }) => {
        const under = doc.components[Number(picked || -1)];
        const place = at
          ? placeAt(at)
          : entry === 'user'
            ? { visibility: 0.96, evolution: 0.5 }
            : under
              ? { visibility: Math.max(0.04, under.visibility - 0.18), evolution: under.evolution }
              : { visibility: 0.5, evolution: 0.5 };
        const made =
          doc.components.push({
            /* known by it while others add one of the same name */
            id: newShortGuid(),
            name: entry === 'user' ? 'User' : 'New component',
            ...place,
            user: entry === 'user' || undefined,
          }) - 1;
        if (!at && under && entry !== 'user') {
          doc.needs.push([Number(picked), made]);
        }
        return String(made);
      },
      sheet: (doc, element, sheets) => {
        const at = Number(element);
        const component = doc.components[at];
        if (!component) {
          return null;
        }
        const { change, locked } = sheets;
        const named = (list: readonly number[]): Choice[] =>
          list.filter(other => doc.components[other]).map(other => [String(other), nth(doc.components, other).name]);
        const needs = doc.needs.filter(need => need[0] === at).map(need => need[1]);
        const neededBy = doc.needs.filter(need => need[1] === at).map(need => need[0]);
        const others = doc.components.map((_, other) => other).filter(other => other !== at);
        return {
          icon: 'wardley',
          title: component.name,
          subtitle: component.user ? 'User' : 'Component',
          groups: [
            [
              'Component',
              [
                [
                  'Name',
                  typed(
                    component.name,
                    name => void change(doc => void (nth(doc.components, at).name = name || 'Component')),
                    locked,
                  ),
                ],
                [
                  'Evolution',
                  choice(
                    middleOf(component.evolution),
                    MIDDLES,
                    value => void change(doc => void (nth(doc.components, at).evolution = Number(value))),
                    locked,
                  ),
                ],
                [
                  'Evolving to',
                  choice(
                    component.evolving === undefined ? '' : middleOf(component.evolving),
                    [['', 'Staying where it is'], ...MIDDLES],
                    value =>
                      void change(doc => void (nth(doc.components, at).evolving = value ? Number(value) : undefined)),
                    locked,
                  ),
                ],
                [
                  'Visibility',
                  component.visibility > 0.66
                    ? 'Visible to the user'
                    : component.visibility > 0.33
                      ? 'Behind the scenes'
                      : 'Invisible to the user',
                ],
                ['Stage', stageOf(component.evolution)],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Value chain',
              [
                [
                  'Needs',
                  {
                    many: named(needs),
                    options: named(others.filter(other => !needs.includes(other) && !neededBy.includes(other))),
                    add: other => void change(doc => void doc.needs.push([at, Number(other)])),
                    remove: other =>
                      void change(doc => {
                        doc.needs = doc.needs.filter(need => !(need[0] === at && need[1] === Number(other)));
                      }),
                    lock: locked,
                  },
                ],
                [
                  'Needed by',
                  named(neededBy)
                    .map(([, name]) => name)
                    .join(', ') || 'Nothing',
                ],
              ],
            ],
            host.properties.leads(component.link, sheets, (doc, link) => void (nth(doc.components, at).link = link)),
            removes(
              'component',
              () =>
                void change(doc => {
                  removeComponent(doc, at);
                }, ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

/* the plane the map is drawn on */
export const PLANE = { width: 740, height: 470, left: 60, right: 680, top: 30, bottom: 410 } as const;

export const x = (evolution: number): number => PLANE.left + evolution * (PLANE.right - PLANE.left);

export const y = (visibility: number): number => PLANE.top + (1 - visibility) * (PLANE.bottom - PLANE.top);

/* a part of the way from 0 to 1, to two places */
const part = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;

/* how visible and how evolved a place on the plane is */
export const placeAt = (at: Point): { visibility: number; evolution: number } => ({
  visibility: part(1 - (at.y - PLANE.top) / (PLANE.bottom - PLANE.top)),
  evolution: part((at.x - PLANE.left) / (PLANE.right - PLANE.left)),
});

/* takes components away, from the last to the first so that the places of the others hold */
function removeComponents(doc: WardleyDocument, elements: readonly string[]): void {
  for (const at of placesOf(elements)) {
    removeComponent(doc, at);
  }
}

/** What a Wardley map is drawn with. */
export interface DrawnWardley {
  readonly diagram: Diagram<WardleyDocument>;
  readonly controls: NamedControls;
  /* where a component that another person marked shows, by its id */
  readonly boxOf: (id: string) => PlaneBox | undefined;
}

/* what the others know a component by: its id, or its name where it has none (follow.ts) */
const keyOf = (one: { readonly id?: string; readonly name: string } | undefined): string | undefined =>
  one && (one.id ?? one.name);

/** What the page of a Wardley map keeps, and what its events do. */
export function useWardley(shown: Shown<WardleyDocument> & DiagramShown<WardleyDocument>): DrawnWardley {
  /* a component is dragged to how visible and how evolved it is, and what is selected with it goes as far */
  const diagram = useDiagram<WardleyDocument>(shown, {
    name: 'The Wardley map',
    field: '.km-edit',
    mover: (element, doc) => {
      const component = doc?.components[Number(element)];
      if (!component) {
        return undefined;
      }
      const to = (dx: number, dy: number) =>
        placeAt({ x: x(component.evolution) + dx, y: y(component.visibility) + dy });
      return {
        within: (dx, dy) => [
          x(to(dx, dy).evolution) - x(component.evolution),
          y(to(dx, dy).visibility) - y(component.visibility),
        ],
        by: (doc, dx, dy) => void Object.assign(nth(doc.components, Number(element)), to(dx, dy)),
      };
    },
    idOf: (doc, element) => keyOf(doc.components[Number(element)]),
  });
  const controls = namedControls(shown, diagram, {
    nameOf: (doc, element) => doc.components[Number(element)]?.name,
    setName: (doc, element, name) => void (nth(doc.components, Number(element)).name = name),
    remove: removeComponents,
    linkKey: (doc, element) => doc.components[Number(element)]?.id ?? `@c.${element}`,
  });
  const boxOf = (id: string): PlaneBox | undefined => {
    const component = diagram.doc?.components.find(one => keyOf(one) === id);
    if (!component) {
      return undefined;
    }
    /* the dot of the component with its name, which goes to the left of it at the commodity end */
    const width = widthOf(component.name, 6.6, 26);
    const at = { x: x(component.evolution), y: y(component.visibility) };
    return { x: toTheLeft(component.evolution) ? at.x + 8 - width : at.x - 8, y: at.y - 26, width, height: 36 };
  };
  return { diagram, controls, boxOf };
}

/** Whether a name goes to the left of its component: at the commodity end it has no room to the right. */
export const toTheLeft = (evolution: number): boolean => evolution > 0.78;
