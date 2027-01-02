/* What the filter of a target audience personas diagram keeps: what its words are in, by its name or by what is described
   of it, with all it is joined to, since an opinion says little without who has it and what it is on. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { PersonasDocument } from '../document';

/** What a filter keeps, as elements (t.0, p.0, o.0), and how many of them it found by themselves. */
export interface Kept {
  readonly elements: ReadonlySet<string>;
  readonly found: number;
}
/** What the words of a filter keep, each of which has to be in it; null while there are none, when everything shows. */
export function keptBy(doc: DeepReadonly<PersonasDocument>, filter: string): Kept | null {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return null;
  }
  const described = new Map<string, string>();
  for (const { of, text } of doc.texts) {
    described.set(of, `${described.get(of) ?? ''}\n${text}`);
  }
  const has = ({ id, name }: { readonly id: string; readonly name?: string | undefined }): boolean => {
    const all = `${name ?? ''}\n${described.get(id) ?? ''}`.toLowerCase();
    return words.every(word => all.includes(word));
  };
  const found = new Set([...doc.topics, ...doc.personas, ...doc.opinions].filter(has).map(one => one.id));
  const kept = new Set(found);
  for (const { id, persona, topic } of doc.opinions) {
    if (found.has(id) || found.has(persona) || found.has(topic)) {
      kept.add(id).add(persona).add(topic);
    }
  }
  const elements = (sort: string, list: ReadonlyArray<{ readonly id: string }>): string[] =>
    list.flatMap((one, at) => (kept.has(one.id) ? [`${sort}.${at}`] : []));
  return {
    elements: new Set([...elements('t', doc.topics), ...elements('p', doc.personas), ...elements('o', doc.opinions)]),
    found: found.size,
  };
}
