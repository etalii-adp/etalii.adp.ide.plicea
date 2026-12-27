/* The settings of the SQL language, in its settings panel (Settings > Tools, under its row): whether SQL files get
   its help at all, and the dialect they are in. Its language service is part of Plicea, so there is no program to name. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { DEFAULT_DIALECT, DIALECT, DIALECTS } from '../dialects';

export const settings: readonly ToolSetting[] = [
  {
    key: 'on',
    label: 'Help with SQL files',
    about:
      'Whether an SQL file that is open as text is checked as you type, with what is wrong underlined and listed in Problems, and what a place may hold offered. Switched off, it is not.',
    kind: 'toggle',
    fallback: true,
  },
  {
    key: DIALECT,
    label: 'Dialect',
    about:
      'The database your queries are for, whose SQL they are checked as. A query for another one says so in a comment on its first line, as -- dialect: mysql.',
    kind: 'choice',
    options: DIALECTS,
    fallback: DEFAULT_DIALECT,
  },
];
