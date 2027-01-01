/* What the template opened.tsx works out without markup: what the diagram offers and takes, and what a person does on
   it. The template holds only what is drawn. */
import {
  addsToSelection,
  followIds,
  namedControls,
  onPlane,
  relate as drawRelation,
  relationWays,
  thingAt,
  togetherOf,
  toolBy,
  useDiagram,
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type NamedControls,
  type PlaneBox,
  type Point,
  type Shown,
  type Together,
  type Tool,
} from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { nth } from '../../../../../core/platform/present';
import { ATTRIBUTE_TYPES, emptyOntology, type OntologyDocument } from '../document';
import {
  addAttribute,
  addType,
  attributeElement,
  attributesOf,
  elementsOf,
  namedBy,
  NEW_RELATION,
  relate,
  relationElement,
  removeElements,
  setAttribute,
  setType,
  typeElement,
  typeIn,
  typeOf,
  type Attribute,
} from '../format/operations';
import { BOX, heightOf, linesOf, placesOf, type DrawnLine, type Place } from '../format/places';
import { ontologySheet } from './sheet';

export type OntologyProps = Shown<OntologyDocument> & { together?: Together };
type Doc = DeepReadonly<OntologyDocument>;

/* an entity type as it is drawn */
export interface DrawnEntity {
  readonly id: string;
  readonly element: string;
  readonly name: string;
  readonly definedIn: string | undefined;
  readonly attributes: ReadonlyArray<Attribute & { element: string }>;
  readonly box: PlaneBox;
}
/* a relation as it is drawn */
export interface DrawnRelation extends DrawnLine {
  readonly element: string;
  readonly name: string;
}
/* what Ontology is drawn with (useOntology) */
export interface DrawnOntology {
  diagram: Diagram<OntologyDocument>;
  controls: NamedControls;
  types: readonly DrawnEntity[];
  relations: readonly DrawnRelation[];
  empty: boolean;
  boxOf: (id: string) => PlaneBox | undefined;
  width: number;
  height: number;
  press: (id: string) => (event: PointerEvent) => void;
  /* draws a relation from an entity type, by its anchor */
  lead: (id: string) => (event: PointerEvent) => void;
}

const onDiagram = (place: Place): Point => ({ x: BOX.margin + place.x, y: BOX.margin + place.y });
const drawnTypes = (doc: Doc): DrawnEntity[] => {
  const places = placesOf(doc);
  return Object.entries(doc.entities).map(([id, type]) => ({
    id,
    element: typeElement(id),
    name: type.name,
    definedIn: type.ext,
    attributes: attributesOf(type).map((one, at) => ({ ...one, element: attributeElement(id, at) })),
    box: { ...onDiagram(places.get(id) ?? { x: 0, y: 0 }), width: BOX.width, height: heightOf(type) },
  }));
};

/* what Ontology shows and what its events do, worked out before it is drawn */
export function useOntology(shown: OntologyProps & DiagramShown<OntologyDocument>): DrawnOntology {
  const { host, pick, change, locked } = shown;
  const diagram = useDiagram<OntologyDocument>(shown, {
    name: 'The ontology model',
    field: '.om-edit',
    mover: (element, doc) => {
      const named = doc ? namedBy(doc, element) : undefined;
      const from = doc && named?.what === 'type' ? placesOf(doc).get(named.id) : undefined;
      return named?.what === 'type' && from
        ? {
            by: (now, dx, dy) => {
              setType(now, named.id, { at: { x: from.x + dx, y: from.y + dy } });
            },
          }
        : undefined;
    },
    idOf: (doc, element) => typeOf(doc, element),
  });
  const doc: Doc = diagram.doc ?? emptyOntology();
  const { selecting, plane, rename, no, run } = diagram;
  const named = namedControls(shown, diagram, {
    nameOf: (now, element) => {
      const one = namedBy(now, element);
      return one?.what === 'type' ? now.entities[one.id]?.name : undefined;
    },
    setName: (now, element, name) => {
      const id = typeOf(now, element);
      if (id) {
        setType(now, id, { name });
      }
    },
    remove: removeElements,
    linkKey: (now, element) => typeOf(now, element) ?? element,
  });
  /* an attribute is renamed in place as its entity type is, and it and a relation are taken away with the menu: they
     are no items another document links */
  const controls: NamedControls = {
    ...named,
    typed: (element, text) => {
      const one = namedBy(doc, element);
      if (one?.what !== 'attribute') {
        named.typed(element, text);
        return;
      }
      rename(null);
      const was = attributesOf(typeIn(doc as OntologyDocument, one.id))[one.at]?.name;
      if (!locked && text.trim() && text.trim() !== was) {
        void change(now => {
          setAttribute(now, one.id, one.at, { name: text });
        });
      }
    },
    menu: event => {
      const element = (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? '';
      const one = namedBy(doc, element);
      if (!one || one.what === 'type' || selecting.ids.length > 1) {
        named.menu(event);
        return;
      }
      pick(element);
      const fixed =
        no ?? (one.what === 'attribute' && doc.entities[one.id]?.ext ? 'It is defined in another model' : null);
      host.shell.menu(
        [
          {
            label: one.what === 'attribute' ? 'Delete Attribute' : 'Delete Relation',
            icon: 'trash',
            disabled: fixed,
            action: () => {
              run(now => {
                removeElements(now, [element]);
                return '';
              });
            },
          },
        ],
        event.clientX,
        event.clientY,
      );
    },
  };
  const types = drawnTypes(doc);
  const boxes = new Map(types.map(type => [type.id, type.box]));
  const lead =
    (id: string) =>
    (event: PointerEvent): void => {
      const [room, box] = [plane.current, boxes.get(id)];
      if (!room || !box || locked || event.button) {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      drawRelation(event, event.currentTarget as HTMLElement, id, {
        targetAt: (x, y) => thingAt(room, x, y, 'data-type'),
        draw: to => {
          const end = to && onPlane(room, to);
          diagram.drawBand(end ? `M${box.x + box.width} ${box.y + box.height / 2}L${end.x} ${end.y}` : null);
        },
        click: () => {
          pick(typeElement(id));
        },
        done: target => {
          let made: number | undefined;
          void change(
            now => {
              made = relate(now, id, target, NEW_RELATION);
            },
            () => (made === undefined ? typeElement(id) : relationElement(made)),
          );
        },
      });
    };
  const lines = linesOf(doc);
  const reach = (side: 'x' | 'y', size: 'width' | 'height'): number =>
    Math.max(0, ...types.map(({ box }) => box[side] + box[size])) + BOX.margin;
  return {
    diagram,
    controls,
    types,
    relations: [...lines].map(([at, line]) => ({
      ...line,
      element: relationElement(at),
      name: nth(doc.relations, at)[2],
    })),
    empty: !types.length && !doc.notes?.length,
    boxOf: id => boxes.get(id),
    width: reach('x', 'width'),
    height: reach('y', 'height'),
    press: id => {
      const press = selecting.press(typeElement(id));
      return event => {
        if (diagram.renaming && typeOf(doc, diagram.renaming) === id) {
          return;
        }
        if (diagram.relating && !addsToSelection(event)) {
          lead(id)(event);
        } else {
          press(event);
        }
      };
    },
    lead,
  };
}

/* the entity type whose box a point of the diagram is in */
const typeUnder = (doc: Doc, { x, y }: Point): string | undefined =>
  drawnTypes(doc).find(({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height)?.id;
/* adds what the Toolbox offers: an entity type where it is dropped, or under the others; an attribute to the entity
   type it is dropped on or that is marked, and to a new one where that is none of this model */
function added(doc: OntologyDocument, entry: string, at: Point | undefined, picked: string): string {
  const place = at && { x: at.x - BOX.margin - BOX.width / 2, y: at.y - BOX.margin - BOX.head / 2 };
  const fresh = (): string => addType(doc, place ? { at: place } : {});
  if (entry === ENTITY_TYPE) {
    return typeElement(fresh());
  }
  const on = at ? typeUnder(doc, at) : typeOf(doc, picked);
  const id = on && !typeIn(doc, on).ext ? on : fresh();
  return attributeElement(id, addAttribute(doc, id, { type: entry }));
}
const ENTITY_TYPE = 'entity-type';
const WAYS = relationWays(
  'Click an entity type, an attribute or a relation to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag what is selected to move it',
  'Drag from one entity type to another to relate them',
);

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = (View: (shown: OntologyProps) => VNode): Tool =>
  toolBy(host =>
    host.shell.editor<OntologyDocument>({
      View: shown => View({ ...shown, together: togetherOf(host, shown.item) }),
      sheet: ontologySheet,
      empty: emptyOntology,
      notes: true,
      follow: followIds<OntologyDocument>(elementsOf),
      onto: 'the diagram',
      offers: [
        { title: 'Model', entries: [{ id: ENTITY_TYPE, label: 'Entity type', icon: 'shapes', color: 'purple' }] },
        {
          title: 'Attributes',
          entries: ATTRIBUTE_TYPES.map(type => ({ id: type, label: type, color: 'yellow', square: true })),
        },
      ],
      ways: WAYS,
      add: (doc, { entry, at, picked }) => added(doc, entry, at, picked),
      selection: {
        all: doc => elementsOf(doc).flatMap(([element]) => (element.startsWith('a.') ? [] : [element])),
        remove: removeElements,
      },
    }),
  );
