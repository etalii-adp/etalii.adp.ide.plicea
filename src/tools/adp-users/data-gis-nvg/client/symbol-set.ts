/* The symbol set NATO Vector Graphics data writes new symbols in, as its settings panel says (Settings > Tools, under its
   row): the letter codes of 15 characters of APP-6B, which it starts with, or the numeric codes of 20 digits of APP-6D.
   It is a setting like any other, kept at the level that is chosen there, the most specific one that sets it holding.
   Symbols of either set are read and drawn whatever it says; it chooses what a symbol that is added is written as. */
import type { ToolHost, ToolSetting } from '../../../../core/client/common/tool/kit';
import { DEFAULT_SYMBOL_SET, SYMBOL_SETS } from '../../library-mil-sym/public';
import { kind } from '../tool';

export const SYMBOL_SET = 'symbolSet';

export const settings: readonly ToolSetting[] = [
  {
    key: SYMBOL_SET,
    label: 'Symbol set',
    about:
      'The standard new symbols are written in. APP-6B writes a symbol as a letter-based code of 15 characters (SFGPUCI----D---), APP-6D as a numeric code of 20 digits (10031000001211000000). Symbols of both are read and drawn whichever is chosen; APP-6B ones are drawn through the APP-6D symbol they correspond to.',
    kind: 'choice',
    options: SYMBOL_SETS,
    fallback: DEFAULT_SYMBOL_SET,
  },
];

/** The scheme new symbols are written in, as the settings say: app6b or app6d. */
export function symbolSetOf(host: ToolHost): string {
  const said = String(host.settings.setting(kind.name, SYMBOL_SET) ?? '');
  return SYMBOL_SETS.some(([id]) => id === said) ? said : DEFAULT_SYMBOL_SET;
}
