/* What each function of the OWL ontology's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it,
   and examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_entity: {
    title: 'Add an entity to the OWL ontology',
    effect: { does: 'adds' },
    examples: [
      {
        sort: 'class',
        name: 'Transformer',
        parent: 'Asset',
        comment: 'A device that changes the voltage of the grid.',
      },
      { sort: 'individual', name: 'Lage Weide substation', parent: 'Substation' },
    ],
  },
  import_entities: {
    title: 'Import entities into the OWL ontology',
    effect: { does: 'adds' },
    when: 'Use it rather than add_entity to add many entities in one call, as from a list, a table or a text read before.',
    examples: [
      {
        entities: [
          { sort: 'class', name: 'Asset' },
          { sort: 'class', name: 'Pump', parent: 'Asset' },
          { sort: 'object_property', name: 'feeds', parent: '' },
        ],
      },
    ],
  },
  rename_entity: {
    title: 'Rename an entity of the OWL ontology',
    effect: { does: 'changes' },
    when: 'It changes the IRI. To change only the name a person reads, set its label with set_annotation.',
  },
  remove_entity: { title: 'Remove an entity from the OWL ontology', effect: { does: 'removes' } },
  set_annotation: {
    title: 'Set an annotation in the OWL ontology',
    effect: { does: 'changes' },
    examples: [{ entity: 'Pump', property: 'comment', value: 'A machine that moves water.', language: 'en' }],
  },
  add_annotation: {
    title: 'Add an annotation value in the OWL ontology',
    effect: { does: 'adds' },
    when: 'Use it for a second value beside those there, as an alternative label; set_annotation replaces the value of a language.',
    examples: [{ entity: 'Pump', property: 'skos:altLabel', value: 'Pomp', language: 'nl' }],
  },
  set_parents: { title: 'Set the parents of a class or property', effect: { does: 'changes' } },
  set_relation: {
    title: 'Set a relation of an entity of the OWL ontology',
    effect: { does: 'changes' },
    examples: [
      { entity: 'feeds', relation: 'domain', values: ['Substation'] },
      { entity: 'ratedPower', relation: 'range', values: ['xsd:decimal'] },
    ],
  },
  add_restriction: {
    title: 'Add a restriction to a class',
    effect: { does: 'adds' },
    examples: [
      { class: 'Substation', property: 'hasTransformer', quantifier: 'min', count: 1, filler: 'Transformer' },
      { class: 'Pump', property: 'feeds', quantifier: 'some', filler: 'Line' },
    ],
  },
  remove_class_expression: { title: 'Remove a class expression from a class', effect: { does: 'removes' } },
  set_characteristics: {
    title: 'Set the characteristics of a property',
    effect: { does: 'changes' },
    examples: [{ property: 'partOf', characteristics: ['transitive'] }],
  },
  add_assertion: {
    title: 'Add a property assertion to an individual',
    effect: { does: 'adds' },
    examples: [{ individual: 'Lage Weide substation', property: 'ratedPower', value: '40' }],
  },
  remove_assertion: { title: 'Remove a property assertion from an individual', effect: { does: 'removes' } },
  set_ontology: { title: 'Set the IRI, version or imports of the OWL ontology', effect: { does: 'changes' } },
};
