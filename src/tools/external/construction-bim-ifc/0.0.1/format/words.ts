/* A model in words, for the agent and for the page: what each thing is called, and the whole building as lines. */
import { elementsOf, storeysOf, type Element } from './elements';
import { ELEVATION, FORMULAS, formulasOf, PARAMETERS, parametersOf } from './shapes/formulas';
import { KIND_NAMES, KINDS } from './schema/kinds';
import type { Entity, Model } from './model';
import { propertySetsOf } from './properties';
import { lookOfMaterial, materialsOf, type Look } from './shapes/shapes';
import type { Vec2 } from './shapes/vectors';

/** What an entity is, in words: IfcBuildingElementProxy is a building element proxy. */
export const typeWords = (type: string): string => {
  const kind = KIND_NAMES.find(one => KINDS[one].type === type);
  if (kind) {
    return KINDS[kind].label;
  }
  const words = type
    .replace(/^Ifc/, '')
    .replace(/StandardCase$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
/** What a thing is called, or what it is where it has no name. */
export const nameOf = (model: Model, entity: Entity | undefined): string =>
  entity ? model.words(entity, 'Name') || typeWords(entity.type) : '';
/** A length in metres, to the millimetre. */
export const metres = (value: number): string => String(Math.round(value * 1000) / 1000 || 0);
const place = ([x, y]: Vec2): string => `${metres(x)}, ${metres(y)}`;
const hex = (share: number): string =>
  Math.round(Math.max(0, Math.min(1, share)) * 255)
    .toString(16)
    .padStart(2, '0');
export const colourSaid = ({ colour }: Look): string => `#${colour.map(hex).join('')}`;
/** The colour of #rrggbb; nothing for anything else. */
export function colourRead(said: string, clear = 0): Look | undefined {
  const found = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(said.trim());
  const part = (at: number): number => Math.round((Number.parseInt(found?.[at] ?? '0', 16) / 255) * 1000) / 1000;
  return found ? { colour: [part(1), part(2), part(3)], clear } : undefined;
}

/** The types a model has that its elements can be of. */
export const typesOf = (model: Model): Entity[] =>
  model.all('IfcTypeObject').filter(one => one.type.endsWith('Type') || one.type.endsWith('Style'));

function elementSaid(model: Model, one: Element): string {
  const entity = model.get(one.id);
  const formulas = formulasOf(model, entity);
  const dims = Object.entries(one.dims).map(
    ([name, value]) => `${name} ${metres(value)}${formulas.has(name) ? ` (=${formulas.get(name) ?? ''})` : ''}`,
  );
  const line =
    one.start && one.end && one.made !== 'filling' ? `from ${place(one.start)} to ${place(one.end)}` : undefined;
  const where =
    line ??
    (one.outline
      ? `corners ${one.outline.map(place).join('; ')}`
      : one.host === undefined
        ? `at ${place([one.at[0], one.at[1]])}${one.turn ? `, turned ${metres(one.turn)}°` : ''}`
        : `in ${one.host}`);
  const type = one.of === undefined ? '' : `, type ${one.of}`;
  const material = materialsOf(model, entity)
    .map(other => model.words(other, 'Name'))
    .join(', ');
  return `- ${one.id} ${typeWords(one.type)} "${one.name}": ${where}; ${dims.join(', ')}${type}${material ? `, of ${material}` : ''}`;
}
const MOST = 250;
/** A model as the agent reads it: its storeys with their elements, its types, materials and parameters. */
export function modelSaid(model: Model): string {
  const project = model.first('IfcProject');
  const elements = elementsOf(model);
  const lines = [
    `BIM model ${nameOf(model, project)} (${model.schema.name}, ${model.form === 'xml' ? 'ifcXML' : 'IFC STEP'}), lengths in metres, angles in degrees, z up. Everything is named by its id.`,
  ];
  const parameters = parametersOf(model);
  if (parameters.length) {
    lines.push(
      '',
      'Parameters:',
      ...parameters.map(
        one =>
          `- ${one.name} = ${metres(one.value)}${one.length ? ' m' : ''}${one.formula === undefined ? '' : ` (=${one.formula})`}${one.error ? `, which has no value: ${one.error}` : ''}`,
      ),
    );
  }
  let shown = 0;
  const told = (list: readonly Element[]): string[] => {
    const some = list.slice(0, Math.max(0, MOST - shown));
    shown += some.length;
    return [
      ...some.map(one => elementSaid(model, one)),
      ...(some.length < list.length ? [`- and ${list.length - some.length} more`] : []),
    ];
  };
  for (const storey of storeysOf(model)) {
    const follows = formulasOf(model, model.get(storey.id)).get(ELEVATION);
    lines.push(
      '',
      `Storey ${storey.id} "${storey.name}" at ${metres(storey.elevation)} m${follows === undefined ? '' : ` (=${follows})`}, ${metres(storey.height)} m high:`,
      ...told(elements.filter(one => one.storey === storey.id)),
    );
  }
  const known = new Set(storeysOf(model).map(one => one.id));
  const others = elements.filter(one => !one.storey || !known.has(one.storey));
  if (others.length) {
    lines.push('', 'On no storey:', ...told(others));
  }
  const types = typesOf(model);
  if (types.length) {
    lines.push(
      '',
      'Types:',
      ...types.slice(0, MOST).map(one => {
        const formulas = [...formulasOf(model, one)].map(([name, formula]) => `${name} = ${formula}`);
        return `- ${one.id} ${one.type} "${model.words(one, 'Name')}"${formulas.length ? `: ${formulas.join(', ')}` : ''}`;
      }),
    );
  }
  const materials = model.all('IfcMaterial');
  if (materials.length) {
    lines.push(
      '',
      'Materials:',
      ...materials.slice(0, MOST).map(one => {
        const look = lookOfMaterial(model, one);
        return `- ${one.id} "${model.words(one, 'Name')}"${look ? ` ${colourSaid(look)}` : ''}`;
      }),
    );
  }
  return lines.join('\n');
}
/** The property sets of a thing in words, those the tool keeps itself left out. */
export const propertiesSaid = (model: Model, entity: Entity): string => {
  const sets = propertySetsOf(model, entity).filter(one => one.name !== FORMULAS && one.name !== PARAMETERS);
  return sets.length
    ? sets
        .map(
          set =>
            `${set.name}: ${set.properties.map(one => `${one.name} = ${String(one.value ?? '(not a single value)')}`).join(', ')}`,
        )
        .join('\n')
    : 'It has no properties.';
};
