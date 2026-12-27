/* The symbols a symbol set has, as they are offered. */
import { type SymbolInfo, knownCode, letterOf, loaded } from './draw';
import { schemeOf } from '../symbols';
import { perhaps } from '../../../../../core/platform/present';
import { letterCodes } from '../legacy/convert';

/** The symbols of a scheme whose name holds what was searched for, at most 200, as a picker lists them: each a friendly
    unit or graphic, present, as its code says. */
export async function symbolList(scheme: string, search: string): Promise<readonly SymbolInfo[]> {
  const known = schemeOf(scheme);
  if (!known?.drawn) {
    return [];
  }
  if (known.letters) {
    return letterList(known.id, known.label, search);
  }
  if (!known.version) {
    return [];
  }
  const lib = await loaded();
  const lookup = lib.MSLookup.getInstance();
  const wanted = search.trim().toLowerCase();
  const found: SymbolInfo[] = [];
  for (const basic of lookup.getIDList(known.version)) {
    const info = perhaps(lookup.getMSLInfo(basic, known.version));
    if (!info || (wanted && !info.getName().toLowerCase().includes(wanted))) {
      continue;
    }
    /* version, context reality, friend, symbol set, present, no headquarters, no amplifier, the entity, no modifiers */
    const code = `${String(known.version).padStart(2, '0')}03${basic.slice(0, 2)}0000${basic.slice(2)}0000`;
    const graphic = info.getGeometry() !== 'point' || info.getMaxPointCount() > 1;
    if (graphic && known.icons) {
      continue;
    }
    found.push({
      scheme: known.id,
      code,
      name: info.getName(),
      standard: known.label,
      drawn: true,
      points: { min: info.getMinPointCount(), max: Math.min(info.getMaxPointCount(), 1000) },
      modifiers: info.getModifiers().map(key => letterOf(lib, key)),
      graphic,
    });
    if (found.length >= 200) {
      break;
    }
  }
  return found;
}

/* The symbols of a scheme of letter codes whose name holds what was searched for, at most 200: each a code the table of
   legacy/ knows, a friend that is present, named as the library names the symbol it is drawn as. */
async function letterList(scheme: string, standard: string, search: string): Promise<readonly SymbolInfo[]> {
  const lib = await loaded();
  const lookup = lib.MSLookup.getInstance();
  const wanted = search.trim().toLowerCase();
  const found: SymbolInfo[] = [];
  const seen = new Set<string>();
  for (const { letters, numeric } of letterCodes()) {
    if (seen.has(letters)) {
      continue;
    }
    seen.add(letters);
    const id = knownCode(lib, numeric);
    const info = id && lookup.getMSLInfo(id);
    if (!info || (wanted && !info.getName().toLowerCase().includes(wanted))) {
      continue;
    }
    found.push({
      scheme,
      code: letters,
      name: info.getName(),
      standard,
      drawn: true,
      points: { min: info.getMinPointCount(), max: Math.min(info.getMaxPointCount(), 1000) },
      modifiers: info.getModifiers().map(key => letterOf(lib, key)),
      graphic: info.getGeometry() !== 'point' || info.getMaxPointCount() > 1,
    });
    if (found.length >= 200) {
      break;
    }
  }
  return found;
}
