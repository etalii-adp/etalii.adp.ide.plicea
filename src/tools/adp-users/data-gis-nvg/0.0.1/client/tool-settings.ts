/* The settings of NATO Vector Graphics data, in its settings panel (Settings > Tools, under its row), each kept at the
   level that is chosen there, the most specific one that sets it holding:
   - the version of NVG its files are read and checked as, which the entry of a file in the .adp of its level may
     override (Properties, NVG version); the service reads it for the checks (service/checks/checks.ts);
   - the symbol set of its documents: the letter codes of 15 characters of APP-6B, which it starts with, or the numeric
     codes of 20 digits of APP-6D, which the entry of a file may override (Properties, Symbol set). A document takes
     symbols of its set only (format/symbol-set.ts); symbols of other schemes are read and drawn;
   - how large a symbol of one place is drawn on the map (Peter, 2026-12-15);
   - whether the map says what the places of a tactical graphic are while it is drawn place by place, as mil-sym-ts
     documents them (a hint at the bottom left of the map), which it does not unless it is asked to (Peter,
     2026-12-15). */
import type { Item, ToolHost, ToolSetting } from '../../../../../core/client/common/tool/kit';
import { DEFAULT_SYMBOL_SET, SYMBOL_SETS } from '../../../../libraries/library-mil-sym/0.0.1/public';
import { SYMBOL_SET, symbolSetFor } from '../format/symbol-set';
import { VERSION_NAMES, VERSION_SETTING } from '../format/version-names';
import { kind } from '../tool';
import { present } from '../../../../../core/platform/present';

export { SYMBOL_SET };

/* the keys of the size of the symbols and of the hint while a graphic is drawn */
export const SYMBOL_SIZE = 'symbolSize';
export const DRAWING_HINTS = 'drawingHints';
/* the sizes a symbol is drawn in, in pixels, and the one it is drawn in where nothing else is said */
export const SYMBOL_SIZES = [
  ['24', 'Small'],
  ['36', 'Medium'],
  ['48', 'Large'],
  ['64', 'Extra large'],
] as const;
export const DEFAULT_SYMBOL_SIZE = 36;

export const settings: readonly ToolSetting[] = [
  {
    key: VERSION_SETTING,
    label: 'NVG version',
    about:
      'The version of NVG files are read and checked as. A file can override it with the NVG version of its entry, in its Properties.',
    kind: 'choice',
    options: VERSION_NAMES.map(name => [name, name] as const),
    fallback: present(VERSION_NAMES[VERSION_NAMES.length - 1], 'VERSION_NAMES[VERSION_NAMES.length - 1]'),
  },
  {
    key: SYMBOL_SET,
    label: 'Symbol set',
    about:
      'The standard the symbols of a document are written in: only symbols of it are added. APP-6B writes a symbol as a letter-based code of 15 characters (SFGPUCI----D---), APP-6D as a numeric code of 20 digits (10031000001211000000). A file can override it with the Symbol set of its entry, in its Properties. Symbols of both are read and drawn; APP-6B ones through the APP-6D symbol they correspond to.',
    kind: 'choice',
    options: SYMBOL_SETS,
    fallback: DEFAULT_SYMBOL_SET,
  },
  {
    key: SYMBOL_SIZE,
    label: 'Symbol size',
    about: 'How large a symbol of one place, as a unit or a piece of equipment, is drawn on the map.',
    kind: 'choice',
    options: SYMBOL_SIZES,
    fallback: String(DEFAULT_SYMBOL_SIZE),
  },
  {
    key: DRAWING_HINTS,
    label: 'Drawing hints',
    about:
      'While a tactical graphic is drawn place by place, the bottom left of the map says which place the next click puts, as the standard describes its places.',
    kind: 'toggle',
    fallback: false,
  },
];

/** How large a symbol is drawn, in pixels, as the settings say. */
export function symbolSizeOf(host: ToolHost): number {
  const said = Number(host.settings.setting(kind.name, SYMBOL_SIZE));
  return SYMBOL_SIZES.some(([size]) => Number(size) === said) ? said : DEFAULT_SYMBOL_SIZE;
}
/** Whether the map says what the places of a graphic are while it is drawn. */
export const drawingHintsOf = (host: ToolHost): boolean => host.settings.setting(kind.name, DRAWING_HINTS) === true;

/** The symbol set of a document, app6b or app6d: as its entry says, else as the settings say (format/symbol-set.ts).
    Without a document, as the settings say. */
export function symbolSetOf(host: ToolHost, item?: Item): string {
  const said = String(host.settings.setting(kind.name, SYMBOL_SET) ?? '');
  return symbolSetFor(item?.entryKeys, {
    [SYMBOL_SET]: SYMBOL_SETS.some(([id]) => id === said) ? said : DEFAULT_SYMBOL_SET,
  });
}
