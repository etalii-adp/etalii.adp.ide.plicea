/* The setting of the calendar in its settings panel (Settings > Tools, under its row): the day its weeks start on. It is
   how a person looks at a calendar and never part of a file, so it can differ for a person, a workspace and a
   project. */
import type { ToolHost, ToolSetting } from '../../../../../core/client/portal/tool/kit';
import { kind } from '../tool';

export const WEEK_START = 'weekStart';
/* the weekdays a week can start on, as days.ts counts them */
const STARTS: Readonly<Record<string, number>> = { monday: 0, sunday: 6, saturday: 5 };

export const settings: readonly ToolSetting[] = [
  {
    key: WEEK_START,
    label: 'Start of the week',
    about: 'The day a week starts on in the year, the month and the week of every calendar.',
    kind: 'choice',
    options: [
      ['monday', 'Monday'],
      ['sunday', 'Sunday'],
      ['saturday', 'Saturday'],
    ],
    fallback: 'monday',
  },
];

/** The weekday a week starts on, from 0 for Monday. */
export const weekStart = (host: ToolHost): number => STARTS[String(host.settings.setting(kind.name, WEEK_START))] ?? 0;
