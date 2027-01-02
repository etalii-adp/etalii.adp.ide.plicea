/* The rings and segments a configuration starts with, as the template of the socio-technical configuration of
   constructive technology assessment has them: the infrastructure in the middle, the aspects of the technology round
   it, then the rules, then the norms and meanings, and outermost what changes in the wider world. They are a start:
   a person renames, adds and removes them. The ids are names that stand for ids (withShortGuids). */
import type { ConfigRing, ConfigSegment } from '../document';

const ASPECTS = [
  ['@artifact', 'Artifact'],
  ['@finance', 'Finance'],
  ['@distribution', 'Distribution'],
  ['@maintenance', 'Maintenance'],
  ['@use', 'User practices'],
  ['@disposal', 'Disposal'],
  ['@supply', 'Supply'],
  ['@production', 'Production'],
] as const;

export const TEMPLATE_RINGS: readonly ConfigRing[] = [
  { id: '@infrastructure', name: 'Infrastructure' },
  { id: '@aspects', name: 'Aspects' },
  { id: '@rules', name: 'Rules and regulations' },
  { id: '@norms', name: 'Cultural and ethical norms and meanings' },
  { id: '@world', name: 'Changes in the wider world' },
];
export const TEMPLATE_SEGMENTS: readonly ConfigSegment[] = ASPECTS.map(([id, name]) => ({
  id,
  name,
  ring: '@aspects',
}));
/** The names that stand for ids in the template. */
export const TEMPLATE_NAMES: readonly string[] = [...TEMPLATE_RINGS, ...TEMPLATE_SEGMENTS].map(one => one.id);
