/* The plan usage of a person in words, for the agent. */
import type { NoUsage, Usage, Window } from '../../format/read';

const windowSaid = (label: string, window: Window | undefined): string[] =>
  window
    ? [`- ${label}: ${Math.round(window.used * 100)}% used${window.resets ? `, starts again at ${window.resets}` : ''}`]
    : [];

/** The plan usage in words, or why it cannot be read. */
export const usageSaid = (usage: Usage | NoUsage): string =>
  'unread' in usage
    ? usage.unread
    : [...windowSaid('5-hour limit', usage.fiveHour), ...windowSaid('Weekly limit', usage.week)].join('\n') ||
      'The plan names no limits.';
