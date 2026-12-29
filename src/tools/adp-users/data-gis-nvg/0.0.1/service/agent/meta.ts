/* What each function of NATO Vector Graphics data's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and
   examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  find_symbols: {
    title: 'Find military symbols by what they stand for',
    effect: { does: 'reads' },
    when: 'Use it before add_point, add_shape or set_attribute to learn the code of a symbol or tactical graphic.',
    examples: [{ search: 'engineer battalion' }, { search: 'phase line', most: 5 }],
  },
  add_point: {
    title: 'Add a point to NATO Vector Graphics data',
    effect: { does: 'adds' },
    when: 'Use it for a unit, a piece of equipment or a place with a symbol.',
    examples: [
      { at: { longitude: 5.12, latitude: 52.09 }, label: 'HQ 1', symbol: 'app6b:SFGPUCI----F---', uri: 'hq-1' },
    ],
  },
  add_measured_shape: {
    title: 'Add a circle, rectangle, sector or corridor to NATO Vector Graphics data',
    effect: { does: 'adds' },
    when: 'Use it for a tactical graphic drawn by measures in metres: a circular or rectangular fire support area, a kill box, a weapon range fan or an air corridor.',
    examples: [
      {
        type: 'circle',
        centre: { longitude: 5.12, latitude: 52.09 },
        r: 800,
        label: 'FSA 1',
        symbol: 'app6b:GFFPACSC-------',
      },
      {
        type: 'corridor',
        places: [
          { longitude: 5.1, latitude: 52.0 },
          { longitude: 5.2, latitude: 52.05 },
        ],
        width: 500,
        symbol: 'app6b:GFGPALC--------',
      },
    ],
  },
  add_shape: {
    title: 'Add a line or an area to NATO Vector Graphics data',
    effect: { does: 'adds' },
    when: 'Use it for a boundary, a route, a phase line or an area of operations.',
    examples: [
      {
        type: 'polygon',
        places: [
          { longitude: 5.1, latitude: 52.0 },
          { longitude: 5.2, latitude: 52.0 },
          { longitude: 5.15, latitude: 52.1 },
        ],
        label: 'Area A',
      },
    ],
  },
  remove_element: { title: 'Remove an element of NATO Vector Graphics data', effect: { does: 'removes' } },
  set_attribute: {
    title: 'Set an attribute of an element of NATO Vector Graphics data',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it to rename, relabel or change the symbol, modifiers or style of one element.',
    examples: [{ element: 'hq-1', name: 'label', value: 'HQ North' }],
  },
  set_modifier: {
    title: 'Set a modifier of an element of NATO Vector Graphics data',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it to set or clear one text modifier of a symbol, as its designation, speed, course or date-time group.',
    examples: [
      { element: 'hq-1', modifier: 'T', value: '1-11' },
      { element: 'hq-1', modifier: 'Z', value: '30' },
      { element: 'hq-1', modifier: 'W', value: '151200ZDEC2026' },
    ],
  },
  move_element: {
    title: 'Move an element of NATO Vector Graphics data',
    effect: { does: 'changes' },
    examples: [{ element: 'hq-1', to: { longitude: 5.2, latitude: 52.1 } }],
  },
  set_places: {
    title: 'Reshape a line or an area of NATO Vector Graphics data',
    effect: { does: 'changes' },
    when: 'Use it to change the course of a boundary, a route or an area; move_element moves the whole of it.',
    examples: [{ element: 'route-1', at: 2, places: [{ longitude: 5.2, latitude: 52.1 }] }],
  },
  set_measures: {
    title: 'Resize a measured shape of NATO Vector Graphics data',
    effect: { does: 'changes' },
    examples: [{ element: 'fsa-1', r: 1200 }],
  },
};
