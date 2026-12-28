/* The symbols Esri's table names (legacy/names.ts, legacy/table.ts), found by what they stand for without mil-sym-ts,
   so that the service may offer them too (the agent's find_symbols of NATO Vector Graphics data): each as the code of a
   friend that is present in APP-6B's letters and in APP-6D's digits, with its name and whether it is a tactical graphic
   of several places. */
import { C_NAMES } from './legacy/names';
import { numericOf } from './legacy/convert';

export interface NamedSymbol {
  readonly name: string;
  readonly app6b: string;
  readonly app6d?: string | undefined;
  /* a tactical graphic: a line or an area of several places, or a point of one */
  readonly graphic: boolean;
}

/** The symbols whose name holds every word searched for, in any case, at most so many. */
export function namedSymbols(search: string, most = 30): readonly NamedSymbol[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found: NamedSymbol[] = [];
  for (const [key, name] of Object.entries(C_NAMES)) {
    const lower = name.toLowerCase();
    if (!words.every(word => lower.includes(word))) {
      continue;
    }
    const app6b = key.startsWith('W') ? `W-${key[2]}-${key.slice(4)}-----` : `${key[0]}F${key[2]}P${key.slice(4)}-----`;
    found.push({
      name: name.replaceAll(' : ', ' / '),
      app6b,
      app6d: numericOf(app6b)?.code,
      graphic: key.startsWith('G'),
    });
    if (found.length >= most) {
      break;
    }
  }
  return found;
}
