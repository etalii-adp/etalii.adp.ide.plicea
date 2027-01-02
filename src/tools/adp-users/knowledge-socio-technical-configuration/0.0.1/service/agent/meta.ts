/* What each function of the socio-technical configuration's agent statement tells the agent beside its name,
   description and parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does,
   and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_topic: {
    title: 'Add a topic to a socio-technical configuration',
    effect: { does: 'adds' },
    when: 'Use it for each technology, service or practice the configuration is about. One topic alone gives the classic socio-technical configuration.',
    examples: [{ name: 'Heat pump', color: 'red', note: 'Heats the house with electricity.' }],
  },
  change_topic: { title: 'Change a topic of a socio-technical configuration', effect: { does: 'changes' } },
  add_ring: {
    title: 'Add a ring to a socio-technical configuration',
    effect: { does: 'adds' },
    when: 'Use it where the topics need a layer the rings do not have, as a ring for geopolitics. The rings a new configuration starts with fit most.',
    examples: [{ name: 'Actors', position: 2, segments: ['Makers', 'Users', 'Regulators'] }],
  },
  change_ring: { title: 'Change a ring of a socio-technical configuration', effect: { does: 'changes' } },
  add_segment: {
    title: 'Add a segment to a ring',
    effect: { does: 'adds' },
    examples: [{ ring: 'Aspects', name: 'Skills' }],
  },
  change_segment: { title: 'Change a segment of a ring', effect: { does: 'changes' } },
  add_element: {
    title: 'Add an element to a socio-technical configuration',
    effect: { does: 'adds' },
    when: 'Use it for one thing that has to be in place for a topic to work. Name every topic that rests on it in the same call.',
    examples: [
      { name: 'Enough installers', place: 'Maintenance', topics: ['Heat pump', 'Rooftop solar'], state: 'strained' },
    ],
  },
  change_element: {
    title: 'Change an element of a socio-technical configuration',
    effect: { does: 'changes' },
    when: 'Use it to let another topic share an element, to say how it stands, or to move it to another segment.',
    examples: [{ element: 'Enough installers', add_topics: ['Car charging at home'] }],
  },
  mark_alike: {
    title: 'Mark two elements as alike',
    effect: { does: 'changes' },
    when: 'Use it for two elements that are not the same thing and still ask the same of people or of a system.',
    examples: [
      {
        element: 'Parking at your own door',
        other: 'A roof of your own',
        why: 'Both need space that the household controls.',
      },
    ],
  },
  merge_elements: {
    title: 'Merge two elements into one',
    effect: { does: 'changes' },
    when: 'Use it where two elements in different wheels are one and the same thing under two names.',
  },
  import_configuration: {
    title: 'Import into a socio-technical configuration',
    effect: { does: 'adds' },
    when: 'Use it rather than the single functions to fill a configuration in one call, as from sources read before.',
    examples: [
      {
        topics: [
          { name: 'Heat pump', color: 'red' },
          { name: 'Rooftop solar', color: 'yellow' },
        ],
        elements: [
          {
            name: 'Room on the street cable',
            place: 'Infrastructure',
            topics: ['Heat pump', 'Rooftop solar'],
            state: 'strained',
          },
          { name: 'A well insulated house', place: 'Infrastructure', topics: ['Heat pump'], state: 'needed' },
        ],
      },
    ],
  },
  find_shared: {
    title: 'Find what topics share',
    effect: { does: 'reads' },
    when: 'Use it to answer what two topics have in common, or which elements most topics lean on, before you advise.',
    examples: [{ topic: 'Heat pump', other: 'Rooftop solar' }, { least: 4 }],
  },
  remove_part: { title: 'Remove from a socio-technical configuration', effect: { does: 'removes' } },
  arrange_wheels: { title: 'Arrange the wheels in a circle', effect: { does: 'changes' } },
};
