/* An ontology model as the agent reads it: a line for each entity type with its attributes, and one for each
   relation. */
import type { OntologyDocument } from '../../document';
import { attributesOf } from '../../format/operations';
import { placesOf } from '../../format/places';

/** A model in the words the agent reads. */
export function describe(doc: OntologyDocument): string {
  const places = placesOf(doc);
  const types = Object.entries(doc.entities).map(([id, type]) => {
    const attributes = attributesOf(type).map(one => `${one.name}: ${one.type}${one.required ? ' (required)' : ''}`);
    const from = type.ext ? `, defined in "${type.ext}"` : '';
    const at = places.get(id);
    return `- "${type.name}" (id ${id}, at ${at?.x ?? 0}, ${at?.y ?? 0}${from}): ${attributes.join('; ') || 'no attributes'}`;
  });
  const named = (id: string): string => `"${doc.entities[id]?.name ?? 'no such entity type'}"`;
  const relations = doc.relations.map(([from, to, label]) => `- ${named(from)} ${label || 'relates to'} ${named(to)}`);
  return [`Entity types (${types.length}):`, ...types, '', `Relations (${relations.length}):`, ...relations].join('\n');
}
