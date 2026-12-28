/* What the Toolbox offers a sheet of mathematics (etalii.adp spec 121, FR-035): the ways Select and Card (a click on the
   plane puts a new card there and starts typing in it), the templates of structures (fraction, roots, scripts,
   under and over, accents, fences, matrices, cases, aligned systems, big operators with limits, integrals with bounds,
   limits, binomials) and the palettes of signs by group (functions, relations, operators, arrows, Greek, letter-like),
   each from the commands the keyboard knows by name (library-math's symbols.ts), so that an entry and its \command
   always make the same. A double click or a drop puts it at the caret of the formula being typed, else at the end of
   the step that is selected, else on a new card. */
import type { ToolboxEntry, ToolboxGroup } from '../../../../../core/client/portal/tool/kit';
import { SELECT } from '../../../../../core/client/portal/tool/kit';
import { COMMANDS, PALETTES, type Command, type Item, token } from '../../../../libraries/library-math/0.0.1/public';
import { present } from '../../../../../core/platform/present';
import { CARD_WAY } from '../../../../libraries/library-math/0.0.1/client/public';

const COMMAND = 'cmd:';

/* how the ways are worked with on the plane, said with their names where the pointer rests */
export const SELECT_HINT =
  'Click a formula to type in it, click the edge of a card to select it, drag a card to move it, Shift-click to add to the selection, and drag over the empty plane to select with a frame. While typing: / makes a fraction, ^ and _ scripts, \\ a command by name (\\alpha, \\sum, \\matrix), Tab goes to the next empty place, Enter adds the next step, Shift+Enter a branch, Escape stops typing';
export const CARD_HINT = 'Click the plane to put a new card there and start typing its first formula';

/* the ways to work that the designer itself offers, beside the entries of the Toolbox that are drawn on the plane */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    two: true,
    entries: [
      { id: SELECT, label: 'Select', icon: 'cursor', colour: 'muted', key: 'V', hint: SELECT_HINT },
      { id: CARD_WAY, label: 'Card', icon: 'plus', colour: 'indigo', key: 'C', hint: CARD_HINT, draws: 'place' },
    ],
  },
];

/* what each entry of a palette says of itself, beside its drawing, which the template adds */
export type Entry = Omit<ToolboxEntry, 'drawing'> & { command: Command };

/** The palettes of the Toolbox, each command an entry; the less used ones folded. */
export function entryGroups(
  commands: readonly Command[] = COMMANDS,
): ReadonlyArray<{ title: string; folded?: boolean; entries: Entry[] }> {
  return PALETTES.map(title => ({
    title,
    ...(title === 'Structures' || title === 'Relations' || title === 'Operators' ? {} : { folded: true }),
    entries: commands
      .filter(command => command.group === title)
      .map(command => ({
        id: COMMAND + command.name,
        label: `${present(command.title[0], 'command.title[0]').toUpperCase()}${command.title.slice(1)} (\\${command.name})`,
        hint: `Double-click or drag into a formula, or type \\${command.name}`,
        command,
      })),
  })).filter(group => group.entries.length);
}

/** The command of an entry of the Toolbox, by its id. */
export const commandOfEntry = (id: string | undefined, commands: readonly Command[] = COMMANDS): Command | undefined =>
  id?.startsWith(COMMAND) ? commands.find(command => command.name === id.slice(COMMAND.length)) : undefined;

/* the item a command makes, as it is drawn on its entry */
export const shownOf = (command: Command): Item => {
  const made = command.made;
  if (made.kind === 'structure') {
    return made.item();
  }
  if (made.kind === 'sign') {
    return token(made.tag, made.text);
  }
  if (made.kind === 'function') {
    return token('mi', made.text);
  }
  return token('mtext', command.shows ?? 'abc');
};
