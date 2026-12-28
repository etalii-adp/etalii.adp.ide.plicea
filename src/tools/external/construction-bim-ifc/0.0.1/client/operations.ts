/* What is added to a model from the page: what the Toolbox puts into it, dropped on the plan or pressed, and what a
   gesture on the plan draws. */
import { idsOf, type Adding, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { NewElement } from '../format/edits/edit-making';
import type { Edit } from '../format/edits/edits';
import { elementIn, elementsOf, isShown, storeysOf } from '../format/elements';
import { parametersOf } from '../format/shapes/formulas';
import { fitsType, KIND_NAMES, kindOf, KINDS, type KindName } from '../format/schema/kinds';
import type { Model } from '../format/model';
import type { Vec2 } from '../format/shapes/vectors';
import { typesOf } from '../format/words';
import { boxOf, planOf, wallNear } from './plan/floor';
import { changedText, parameterKey, why, type Box } from './working';
import { ignored } from '../../../../../core/log';

/** What the page of an item shows that what is added there takes over: its storey, and the type chosen for a kind. */
export interface Showing {
  storey: string | undefined;
  readonly types: Map<KindName, string>;
  /** where a place of the page is on the plan, in metres; nothing beside the plan */
  onPlan: ((x: number, y: number) => Vec2 | undefined) | undefined;
}
const showings = new Map<string, Showing>();
/** What the page of an item shows now, kept for as long as the window is there. */
export function showingOf(item: string): Showing {
  let one = showings.get(item);
  if (!one) {
    showings.set(item, (one = { storey: undefined, types: new Map(), onPlan: undefined }));
  }
  return one;
}

/** The kind an entry of the Toolbox makes; nothing for one that makes no element. */
export const kindIn = (entry: string): KindName | undefined =>
  entry === 'gable' ? 'roof' : KIND_NAMES.find(one => one === entry);
/** How far from a wall a door or a window still finds it, in metres. */
export const REACH = 0.6;

/** The types of a model that fit what an entry makes. */
export const typesFor = (model: Model, kind: KindName): Array<{ id: string; name: string }> =>
  typesOf(model)
    .filter(one => fitsType(KINDS[kind].type, one.type))
    .map(one => ({ id: one.id, name: model.words(one, 'Name') || KINDS[kind].label }));
/** What a new element of a kind is given: the storey that shows and the type that is chosen, where they are there. */
export function givenFor(model: Model, kind: KindName, showing: Showing): NewElement {
  const type = showing.types.get(kind);
  return {
    ...(showing.storey !== undefined && model.get(showing.storey) ? { storey: showing.storey } : {}),
    ...(type !== undefined && model.get(type) ? { of: type } : {}),
  };
}
/** Puts what takes one place on the plan: a column, a stair, and a door or a window into the wall that is near. */
export function put(edit: Edit, entry: string, at: Vec2, showing: Showing, reach = REACH): string {
  const kind = kindIn(entry);
  const { model } = edit;
  if (!kind) {
    throw new Error(`Nothing is made of ${entry}.`);
  }
  const given = givenFor(model, kind, showing);
  switch (kind) {
    case 'door':
    case 'window': {
      const walls = elementsOf(model).filter(one => showing.storey === undefined || one.storey === showing.storey);
      const near = wallNear(walls, at, reach);
      if (!near) {
        throw new Error(`A ${kind} goes into a wall: put it on one.`);
      }
      return edit.addFilling(kind, near.wall.id, near.along, given);
    }
    case 'column':
    case 'furniture':
    case 'box':
    case 'stair':
    case 'roof':
      return edit.addAt(kind, at, 0, given);
    case 'wall':
      return edit.addWall([at[0] - 2, at[1]], [at[0] + 2, at[1]], given);
    case 'beam':
      return edit.addBeam([at[0] - 2, at[1]], [at[0] + 2, at[1]], given);
    case 'slab':
    case 'space':
      return edit.addOutline(
        kind,
        [
          [at[0] - 2, at[1] - 2],
          [at[0] + 2, at[1] - 2],
          [at[0] + 2, at[1] + 2],
          [at[0] - 2, at[1] + 2],
        ],
        given,
      );
  }
}
/* the middle of what the storey has, or where a building starts */
function middleFor(model: Model, showing: Showing): Vec2 {
  const box = boxOf(planOf(model, showing.storey));
  return box ? [Math.round((box.least[0] + box.most[0]) / 2), Math.round((box.least[1] + box.most[1]) / 2)] : [0, 0];
}
/* a name none of some others has: Parameter1 */
function freeName(names: readonly string[], base: string, apart = ' '): string {
  const taken = new Set(names);
  for (let count = 1; ; count++) {
    const name = `${base}${apart}${count}`;
    if (!taken.has(name)) {
      return name;
    }
  }
}
/** Adds a storey over the highest one, as high as that one is. */
export function addStorey(edit: Edit): string {
  const storeys = storeysOf(edit.model);
  const last = storeys.at(-1);
  return edit.addStorey(
    last
      ? freeName(
          storeys.map(one => one.name),
          'Storey',
        )
      : 'Ground floor',
    last ? last.elevation + last.height : 0,
  );
}
/** Adds a type of the kind of what is selected, a wall where that has none, and makes what is selected follow it. */
export function addType(edit: Edit, picked: readonly string[]): string {
  const { model } = edit;
  const first = picked.map(id => elementIn(model, id)).find(one => one);
  const kind = (first && kindOf(first)) ?? 'wall';
  const label = `${KINDS[kind].label} type`;
  const id = edit.addType(
    kind,
    freeName(
      typesOf(model).map(one => model.words(one, 'Name')),
      label,
    ),
  );
  const follows = picked.filter(one => {
    const entity = model.get(one);
    return entity && isShown(model, entity) && fitsType(entity.type, KINDS[kind].typed);
  });
  /* the type says what the first of them measures, so that nothing changes until the type does */
  if (first) {
    for (const name of ['Thickness', 'Height', 'Width', 'Depth', 'Sill']) {
      const value = first.dims[name];
      if (value !== undefined && first.sets.includes(name)) {
        try {
          edit.setTypeMeasure(id, name, Math.round(value * 1e4) / 1e4);
        } catch (error) {
          /* a measure the type of this kind does not say, as the thickness of a room */ ignored(
            'construction-bim-ifc/operations',
          )(error);
        }
      }
    }
    edit.assignType(follows, id);
  }
  return id;
}
/** Adds a material with a colour, and makes what is selected of it. */
export function addMaterial(edit: Edit, picked: readonly string[]): string {
  const { model } = edit;
  const names = model.all('IfcMaterial').map(one => model.words(one, 'Name'));
  const id = edit.addMaterial(freeName(names, 'Material'), { colour: [0.7, 0.7, 0.7], clear: 0 });
  const elements = picked.filter(one => {
    const entity = model.get(one);
    return entity && (isShown(model, entity) || model.is(entity, 'IfcTypeObject'));
  });
  if (elements.length) {
    edit.assignMaterial(elements, id);
  }
  return id;
}
/** Adds a parameter of one metre. */
export function addParameter(edit: Edit): string {
  const name = freeName(
    parametersOf(edit.model).map(one => one.name),
    'Parameter',
    '',
  );
  edit.setParameter(name, { value: 1 });
  return parameterKey(name);
}

/** Adds what an entry of the Toolbox stands for, and answers its key; what cannot be added is said in the Problems. */
export function addEntry(host: ToolHost, box: Box, adding: Adding): string {
  const { entry, item, dropped, picked } = adding;
  const showing = showingOf(item.id);
  const ids = idsOf(picked);
  try {
    const { text, made } = changedText({ host, item }, box.text, edit => {
      switch (entry) {
        case 'storey':
          return addStorey(edit);
        case 'type':
          return addType(edit, ids);
        case 'material':
          return addMaterial(edit, ids);
        case 'parameter':
          return addParameter(edit);
        default: {
          const at = dropped && showing.onPlan?.(dropped.x, dropped.y);
          const wall = ids.map(id => elementIn(edit.model, id)).find(one => one?.made === 'wall');
          if (!at && (entry === 'door' || entry === 'window') && wall?.start && wall.end) {
            return put(edit, entry, [(wall.start[0] + wall.end[0]) / 2, (wall.start[1] + wall.end[1]) / 2], {
              ...showing,
              storey: undefined,
            });
          }
          return put(edit, entry, at ?? middleFor(edit.model, showing), showing);
        }
      }
    });
    box.text = text;
    return typeof made === 'string' ? made : '';
  } catch (error) {
    host.problems.failed(item, why(error));
    return picked;
  }
}
