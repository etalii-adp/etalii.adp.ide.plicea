/* What the agent can do with the properties of a knowledge table and their options. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, PROPERTY, change, done, optionOf, propertyAt } from './parts';
import { agentFunction as fn, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { COLOURS, TYPES, type TableProperty } from '../../document';
import {
  CALCULATE,
  HOLDS,
  NAME_FROM,
  SHOWS,
  TARGET,
  VIA,
  relationArgs,
  relationText,
  rollupArgs,
  rollupText,
} from './describe';
import { createRelation, setRelationLimit, setRelationShows, setRelationTarget } from '../../format/operations/rows';
import { addOption, addProperty, deleteProperty, renameProperty } from '../../format/operations/properties';
import { present } from '../../../../../../core/platform/present';
import { setRollup } from '../../format/operations';
import { changePropertyType, deleteOption } from '../../format/operations/property-types';
import { UNNAMED } from '../../format/query/values';

export const properties: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_property',
    'Adds a property (a column) of a type; a selection can be given its options at once.',
    {
      name: { type: 'string', description: 'What it is called.' },
      type: { type: 'string', description: 'The type of its values.', enum: TYPES },
      options: { type: 'array', items: { type: 'string' }, description: 'The options of a selection.' },
      target: TARGET,
      holds: HOLDS,
      via: VIA,
      shows: SHOWS,
      name_from: NAME_FROM,
      calculate: CALCULATE,
    },
    ['name', 'type'],
    change((table, args, doc: Doc) => {
      const type = textArg(args, 'type') as TableProperty['type'];
      if ((args.target || args.holds !== undefined) && type !== 'relation') {
        throw new Error('Only a relation has a target and says how many a cell holds.');
      }
      const name = textArg(args, 'name');
      const relation = type === 'relation' ? relationArgs(table, args, doc.identity.id) : {};
      const { made } = done(
        type === 'relation'
          ? createRelation(table, name, {
              target: relation.target,
              limit: relation.limit,
              shows: relation.shows,
            })
          : addProperty(table, name, type),
      );
      for (const option of textsArg(args, 'options')) {
        done(addOption(table, present(made, 'made'), option));
      }
      const rollup = type === 'relation' ? {} : rollupArgs(table, args);
      if (Object.keys(rollup).length && type !== 'rollup') {
        throw new Error('Only a rollup fetches and shows.');
      }
      if (type === 'rollup') {
        done(setRollup(table, present(made, 'made'), rollup));
      }
      const property = propertyAt(table, present(made, 'made'));
      return { said: `Added the ${type} property "${property.name}" (id ${made}).`, label: `Add ${property.name}` };
    }),
  ),
  fn(
    'change_property',
    'Renames a property, or gives it another type; its values are converted where they have a meaning in it.',
    {
      property: PROPERTY,
      name: { type: 'string', description: 'Its new name.' },
      type: { type: 'string', description: 'Its new type.', enum: TYPES },
    },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const was = property.name;
      const name = textArg(args, 'name', true);
      if (name) {
        done(renameProperty(table, property.id, name));
      }
      const type = textArg(args, 'type', true) as TableProperty['type'] | '';
      if (type) {
        done(changePropertyType(table, property.id, type, UNNAMED));
      }
      return { said: `"${was}" is now the ${property.type} property "${property.name}".`, label: `Change ${was}` };
    }),
  ),
  fn(
    'set_relation',
    'Says what a relation names, how many a cell holds and what a row it names is shown and searched by; what is not given stays.',
    { property: PROPERTY, target: TARGET, holds: HOLDS, shows: SHOWS },
    ['property'],
    change((table, args, doc: Doc) => {
      const property = propertyAt(table, textArg(args, 'property'));
      if (property.type !== 'relation') {
        throw new Error(`"${property.name}" is no relation.`);
      }
      const asked = relationArgs(table, args, doc.identity.id, property.target);
      if ('target' in asked) {
        done(setRelationTarget(table, property.id, asked.target, doc.identity.id));
      }
      if ('limit' in asked) {
        done(setRelationLimit(table, property.id, asked.limit));
      }
      if ('shows' in asked) {
        done(setRelationShows(table, property.id, asked.shows));
      }
      return { said: `"${property.name}"${relationText(table, property)}.`, label: `Change ${property.name}` };
    }),
  ),
  fn(
    'set_rollup',
    'Says what a rollup fetches, what it shows of each and whether it calculates them; what is not given stays.',
    { property: PROPERTY, via: VIA, shows: SHOWS, name_from: NAME_FROM, calculate: CALCULATE },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      if (property.type !== 'rollup') {
        throw new Error(`"${property.name}" is no rollup.`);
      }
      done(setRollup(table, property.id, rollupArgs(table, args, property)));
      return { said: `"${property.name}"${rollupText(table, property)}.`, label: `Change ${property.name}` };
    }),
  ),
  fn(
    'remove_property',
    'Takes a property away, with every value of it.',
    { property: PROPERTY },
    ['property'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      done(deleteProperty(table, property.id));
      return { said: `Took "${property.name}" away.`, label: `Remove ${property.name}` };
    }),
  ),
  fn(
    'add_option',
    'Adds an option to a selection or a multiple selection.',
    {
      property: PROPERTY,
      name: { type: 'string', description: 'What the option is called.' },
      colour: { type: 'string', description: 'Its colour.', enum: COLOURS },
    },
    ['property', 'name'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const name = textArg(args, 'name');
      done(addOption(table, property.id, name, textArg(args, 'colour', true) || undefined));
      return { said: `Added the option "${name}" to "${property.name}".`, label: `Add option ${name}` };
    }),
  ),
  fn(
    'remove_option',
    'Takes an option of a selection away; the cells that chose it are left without it.',
    { property: PROPERTY, option: { type: 'string', description: 'The option: its name, or its id.' } },
    ['property', 'option'],
    change((table, args) => {
      const property = propertyAt(table, textArg(args, 'property'));
      const option = optionOf(property, textArg(args, 'option'));
      done(deleteOption(table, property.id, option));
      return { said: `Took the option "${textArg(args, 'option')}" away.`, label: `Remove option ${option}` };
    }),
  ),
];
