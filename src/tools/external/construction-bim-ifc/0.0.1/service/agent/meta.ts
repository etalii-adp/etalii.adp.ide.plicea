/* What each function of the BIM model tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

const changes = { does: 'changes', repeatable: true } as const;
export const metas: Readonly<Record<string, AgentFunctionMeta>> = {
  read_element: { title: 'Read an element with its properties', effect: { does: 'reads', repeatable: true } },
  add_wall: {
    title: 'Add a wall',
    effect: { does: 'adds' },
    when: 'Walls whose ends are at the same place are joined at that corner.',
    examples: [{ start: { x: 0, y: 0 }, end: { x: 6, y: 0 }, name: 'South wall', height: 2.8 }],
  },
  add_opening: {
    title: 'Add a door or a window to a wall',
    effect: { does: 'adds' },
    examples: [{ kind: 'window', wall: '120', along: 2.5, width: 1.4, height: 1.2, sill: 0.9 }],
  },
  add_area: {
    title: 'Add a slab, a flat roof or a room',
    effect: { does: 'adds' },
    examples: [
      {
        kind: 'slab',
        corners: [
          { x: 0, y: 0 },
          { x: 6, y: 0 },
          { x: 6, y: 4 },
          { x: 0, y: 4 },
        ],
      },
    ],
  },
  add_object: {
    title: 'Add a column, furniture, a box, a stair or a pitched roof',
    effect: { does: 'adds' },
    examples: [{ kind: 'column', x: 2, y: 3, measures: [{ measure: 'Diameter', value: 0.3 }] }],
  },
  add_beam: { title: 'Add a beam', effect: { does: 'adds' } },
  set_measure: {
    title: 'Set a measure of an element',
    effect: changes,
    when: 'Give a formula where the measure should follow a parameter, and a value where it should not.',
    examples: [
      { element: '120', measure: 'Height', formula: 'WallHeight' },
      { element: '120', measure: 'Thickness', value: 0.3 },
    ],
  },
  move_elements: { title: 'Move elements', effect: { does: 'changes' } },
  turn_element: { title: 'Turn an element', effect: changes },
  set_line: { title: 'Set where a wall or a beam starts and ends', effect: changes },
  set_corners: { title: 'Set the corners of a slab, a flat roof or a room', effect: changes },
  duplicate_elements: { title: 'Copy elements', effect: { does: 'adds' } },
  remove_elements: { title: 'Remove elements or storeys', effect: { does: 'removes' } },
  rename_element: { title: 'Rename an element, a storey, a type or a material', effect: changes },
  set_colour: { title: 'Set the color of an element or a material', effect: changes },
  add_storey: { title: 'Add a storey', effect: { does: 'adds' }, examples: [{ name: 'First floor', elevation: 3 }] },
  set_elevation: { title: 'Set how high a storey lies', effect: changes },
  move_to_storey: { title: 'Move elements to another storey', effect: changes },
  add_type: {
    title: 'Add a type',
    effect: { does: 'adds' },
    when: 'Use a type where several elements should have the same measures: a measure of the type is one of all of them.',
    examples: [{ kind: 'wall', name: 'Outer wall' }],
  },
  assign_type: { title: 'Say of which type elements are', effect: changes },
  set_type_measure: {
    title: 'Set a measure of all elements of a type',
    effect: changes,
    examples: [{ type: '80', measure: 'Thickness', formula: 'WallThickness' }],
  },
  remove_type_measure: { title: 'Take a measure off a type', effect: { does: 'removes' } },
  set_parameter: {
    title: 'Add or change a parameter',
    effect: changes,
    when: 'Use parameters for what the building is changed by: every measure with a formula that names one follows it.',
    examples: [
      { parameter: 'WallHeight', value: 2.8 },
      { parameter: 'WindowHeight', formula: 'WallHeight - 1.4' },
    ],
  },
  rename_parameter: { title: 'Rename a parameter', effect: { does: 'changes' } },
  remove_parameter: { title: 'Remove a parameter', effect: { does: 'removes' } },
  set_property: {
    title: 'Set a property of an element or a type',
    effect: changes,
    examples: [{ element: '120', set: 'Pset_WallCommon', property: 'FireRating', text: 'F60' }],
  },
  remove_property: { title: 'Remove a property', effect: { does: 'removes' } },
  add_material: { title: 'Add a material', effect: { does: 'adds' }, examples: [{ name: 'Brick', colour: '#a5563c' }] },
  assign_material: { title: 'Say what elements are made of', effect: changes },
  remove_material_or_type: { title: 'Remove a material or a type', effect: { does: 'removes' } },
};
