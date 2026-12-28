/* The rows at the left of the page, in tabs: the building with its storeys and what is on each, the types, the
   materials and the parameters. */
import { elementsOf, storeysOf, type Element } from '../format/elements';
import { formulasOf, parametersOf } from '../format/shapes/formulas';
import type { Model } from '../format/model';
import { lookOfMaterial } from '../format/shapes/shapes';
import { colourSaid, metres, nameOf, typesOf, typeWords } from '../format/words';
import { parameterKey } from './working';

export interface Row {
  readonly key: string;
  readonly depth: number;
  /** a drawing of drawings.tsx, or an icon of the icon set */
  readonly icon: string;
  readonly name: string;
  readonly note?: string;
  readonly dim?: boolean;
  readonly colour?: string;
  /** a heading of rows no entity stands for: it cannot be selected */
  readonly heads?: boolean;
}
export interface Section {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly Row[];
  /** what a new user reads where there is nothing yet */
  readonly none: string;
}
/* the drawing of an element (drawings.tsx), by how the name of its entity starts */
const DRAWINGS: ReadonlyArray<readonly [starts: string, drawing: string]> = [
  ['IfcWall', 'wall'],
  ['IfcCurtainWall', 'wall'],
  ['IfcDoor', 'door'],
  ['IfcWindow', 'window'],
  ['IfcSlab', 'slab'],
  ['IfcRoof', 'gable'],
  ['IfcColumn', 'column'],
  ['IfcBeam', 'beam'],
  ['IfcMember', 'beam'],
  ['IfcStair', 'stair'],
  ['IfcSpace', 'space'],
  ['IfcFurni', 'furniture'],
];
const drawingOf = (type: string): string => DRAWINGS.find(([starts]) => type.startsWith(starts))?.[1] ?? 'box';
const measured = (one: Element): string => {
  const { Length, Width, Height } = one.dims;
  const first = Length ?? Width;
  return first === undefined ? '' : `${metres(first)}${Height === undefined ? '' : ` × ${metres(Height)}`} m`;
};

/** The rows of a model. */
export function sectionsOf(model: Model): Section[] {
  const elements = elementsOf(model);
  const storeys = storeysOf(model);
  const inside = new Map<string, Element[]>();
  for (const one of elements) {
    if (one.host !== undefined) {
      inside.set(one.host, [...(inside.get(one.host) ?? []), one]);
    }
  }
  const known = new Set(elements.map(one => one.id));
  const row = (one: Element, depth: number): Row[] => [
    {
      key: one.id,
      depth,
      icon: drawingOf(one.type),
      name: one.name || typeWords(one.type),
      note: measured(one),
      dim: !one.name,
    },
    ...(inside.get(one.id) ?? []).flatMap(other => row(other, depth + 1)),
  ];
  /* what is in a wall stands under the wall, whatever storey the file says it is on */
  const own = (some: readonly Element[], depth: number): Row[] =>
    some.filter(one => one.host === undefined || !known.has(one.host)).flatMap(one => row(one, depth));
  const project = model.first('IfcProject');
  const storeyIds = new Set(storeys.map(one => one.id));
  const byStorey = new Map<string, Element[]>();
  for (const one of elements) {
    const on = one.storey !== undefined && storeyIds.has(one.storey) ? one.storey : '';
    const list = byStorey.get(on);
    if (list) {
      list.push(one);
    } else {
      byStorey.set(on, [one]);
    }
  }
  const loose = byStorey.get('') ?? [];
  return [
    {
      id: 'model',
      label: 'Model',
      none: 'Nothing is in the file yet.',
      rows: [
        ...(project ? [{ key: project.id, depth: 0, icon: 'house', name: nameOf(model, project) }] : []),
        ...[...storeys].reverse().flatMap(storey => [
          {
            key: storey.id,
            depth: 1,
            icon: 'storey',
            name: storey.name || 'Storey',
            note: `at ${metres(storey.elevation)} m`,
          },
          ...own(byStorey.get(storey.id) ?? [], 2),
        ]),
        ...(loose.length
          ? [{ key: '', depth: 1, icon: 'storey', name: 'On no storey', dim: true, heads: true }, ...own(loose, 2)]
          : []),
      ],
    },
    {
      id: 'types',
      label: 'Types',
      none: 'A type gives all its walls, doors or windows the same measures: change it once, and they all follow. Add one from the Toolbox.',
      rows: typesOf(model).map(one => ({
        key: one.id,
        depth: 0,
        icon: drawingOf(one.type),
        name: nameOf(model, one),
        note:
          [...formulasOf(model, one)].map(([name, formula]) => `${name} ${formula}`).join(', ') || typeWords(one.type),
      })),
    },
    {
      id: 'materials',
      label: 'Materials',
      none: 'A material says what things are made of, and the colour they have. Add one from the Toolbox.',
      rows: model.all('IfcMaterial').map(one => {
        const look = lookOfMaterial(model, one);
        return {
          key: one.id,
          depth: 0,
          icon: 'palette',
          name: nameOf(model, one),
          ...(look ? { colour: colourSaid(look), note: colourSaid(look) } : {}),
        };
      }),
    },
    {
      id: 'parameters',
      label: 'Parameters',
      none: 'A parameter is a number with a name, as WallHeight, that any measure can follow: type =WallHeight in a measure. Add one from the Toolbox.',
      rows: parametersOf(model).map(one => ({
        key: parameterKey(one.name),
        depth: 0,
        icon: 'sigma',
        name: one.name,
        note: `${one.formula === undefined ? '' : `=${one.formula} is `}${one.error ?? `${metres(one.value)}${one.length ? ' m' : ''}`}`,
      })),
    },
  ];
}
/** The tab a key has its row in. */
export const sectionWith = (sections: readonly Section[], key: string): Section | undefined =>
  sections.find(section => section.rows.some(one => one.key === key));
