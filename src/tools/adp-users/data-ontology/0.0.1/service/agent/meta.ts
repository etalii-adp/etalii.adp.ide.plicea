/* What each function of the agent is called, and what it does to the model, for the page that shows it and for who
   calls it from outside. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const META: Readonly<Record<string, AgentFunctionMeta>> = {
  add_entity_type: {
    title: 'Add an entity type to an ontology model',
    effect: { does: 'adds' },
    examples: [{ name: 'Meter', attributes: [{ name: 'serialNumber', type: 'text', required: true }] }],
  },
  set_entity_type: {
    title: 'Change an entity type of an ontology model',
    effect: { does: 'changes' },
    examples: [{ entity_type: 'Meter', name: 'SmartMeter' }],
  },
  remove_entity_type: { title: 'Remove an entity type of an ontology model', effect: { does: 'removes' } },
  add_attribute: {
    title: 'Add an attribute to an entity type',
    effect: { does: 'adds' },
    examples: [{ entity_type: 'Meter', name: 'installedOn', type: 'date' }],
  },
  set_attribute: {
    title: 'Change an attribute of an entity type',
    effect: { does: 'changes' },
    examples: [{ entity_type: 'Meter', attribute: 'installedOn', required: true }],
  },
  remove_attribute: { title: 'Remove an attribute of an entity type', effect: { does: 'removes' } },
  add_relation: {
    title: 'Relate two entity types',
    effect: { does: 'adds' },
    examples: [{ from: 'ServicePoint', to: 'Meter', label: 'measuredBy' }],
  },
  set_relation: { title: 'Change a relation between two entity types', effect: { does: 'changes' } },
  remove_relation: { title: 'Remove a relation between two entity types', effect: { does: 'removes' } },
};
