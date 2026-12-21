/* The symbol set of a document of NATO Vector Graphics data (Peter, 2026-12-15): the standard its symbols are written in,
   APP-6B (letter-based codes of 15 characters) or APP-6D (numeric codes of 20 digits). A document's entry in the .adp of
   its level may say it (the key symbolSet, a row of its Properties); else the tool's setting Symbol set says it; else it
   is APP-6B. A symbol of the other set is not added to it: not from the Toolbox, the Properties or the agent, and one
   that is there already is a warning in the Problems (service/checks). Symbols of other schemes are read and drawn. */
import {
  DEFAULT_SYMBOL_SET,
  isSymbolCode,
  schemeOf,
  SYMBOL_SETS,
} from '../../../../libraries/library-mil-sym/0.0.1/public';

/* the key of the tool's setting and of the entry of a file that say it */
export const SYMBOL_SET = 'symbolSet';

const isSet = (value: unknown): value is string => SYMBOL_SETS.some(([id]) => id === value);

/** The symbol set of a document: as its entry says, else as the tool's settings say, else APP-6B. */
export function symbolSetFor(
  keys: Readonly<Record<string, string>> | undefined,
  settings: Readonly<Record<string, unknown>> | undefined,
): string {
  const own = keys?.[SYMBOL_SET];
  if (isSet(own)) {
    return own;
  }
  const said = settings?.[SYMBOL_SET];
  return isSet(said) ? said : DEFAULT_SYMBOL_SET;
}

/** The name of a symbol set as a person reads it: APP-6B. */
export const setLabel = (set: string): string => schemeOf(set)?.label ?? set;

/** What is wrong with writing a symbol (scheme and code) into a document of a symbol set, in words; nothing where it
    fits. */
export function symbolRefused(set: string, scheme: string, code: string): string | undefined {
  if (scheme.toLowerCase() !== set) {
    return `The symbol set of this document is ${setLabel(set)}, so its symbols are ${set}:… codes; ${scheme}:${code} is ${setLabel(scheme)}.`;
  }
  if (!isSymbolCode(set, code)) {
    return schemeOf(set)?.letters
      ? `"${code}" is no ${setLabel(set)} code: one is 15 characters, letters, digits and -, as SFGPUCI----D---.`
      : `"${code}" is no ${setLabel(set)} code: one is 20 digits, as 10031000001211000000.`;
  }
  return undefined;
}
