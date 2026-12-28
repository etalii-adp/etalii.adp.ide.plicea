/* The Settings dialog, as IntelliJ has its Settings: the pages in a tree at the left, with a field that searches every
   setting, and the page that is chosen at the right. Appearance and Keymap are set at a level (layered.ts): the host
   instance, the user, the workspace or the project, chosen at the top of the page, and each setting says which level
   what holds of it comes from. Nothing is kept until OK, and Cancel keeps nothing.
   "Collaboration" (spec 102, FR-044, research R11) is the signalling relays, the STUN servers and a TURN server a
   collaboration connects through, kept as the person's other settings are, in the browser or in the account. What is
   left empty is the deployment's, or else the default. */
import type { personal } from '../../../../storage';
import { LEVEL_NAMES, type LevelName, PAGES, type Setting } from './layered/setting';
import { ownKeyOf, ownValueAt, secretsLockedWhy, settingOf, valueAt } from './layered/apply-layered';
import type { EntryColumn } from '../../../contract/types';
import { NOT_SET_FROM, type SettingRow, withPanels } from '../../settings/use-fetch';
import { entryIdsIn } from '../../settings/entries';
import { neededBy, notHereSaid, settings, toolRows } from './layered/tool-rows';
import { STRUCTURED, TOOLS_VIEW, TOOL_KEY } from './layered';
import { present } from '../../../../platform/present';
import {
  AGENT_API,
  AGENT_CONNECTION,
  agentSettingOf,
  levelledSettingOf,
  notSettableWhy,
  settableAt,
} from '../../../../storage/rules';
import { visitsClone } from '../../connect';
import { inApp } from '../app/app';
import { LOCATION_KEYS, type LocationKey, TOOL_LOCATIONS, listOf } from '../app/tool-locations';

const RELAY = /^wss?:\/\/[^\s,]+$/;

const STUN = /^stuns?:[^\s,]+$/;

const TURN = /^turns?:[^\s,]+$/;

const linesOf = (text: string): string[] =>
  text
    .split(/\s+/)
    .map(one => one.trim())
    .filter(Boolean);

/* what the person typed, as kept, with what was no address of its kind */
export function collaborationOf(typed: {
  relays: string;
  stun: string;
  turnUrl: string;
  turnName: string;
  turnSecret: string;
}): { kept: NonNullable<ReturnType<typeof personal.get>['collaborate']> | undefined; wrong: string[] } {
  const relays = linesOf(typed.relays);
  const stun = linesOf(typed.stun);
  const turnUrl = typed.turnUrl.trim();
  const wrong = [
    ...relays.filter(one => !RELAY.test(one)),
    ...stun.filter(one => !STUN.test(one)),
    ...(turnUrl && !TURN.test(turnUrl) ? [turnUrl] : []),
  ];
  const kept = {
    relays: relays.filter(one => RELAY.test(one)),
    stun: stun.filter(one => STUN.test(one)),
    ...(turnUrl && TURN.test(turnUrl)
      ? { turn: { url: turnUrl, username: typed.turnName.trim(), credential: typed.turnSecret } }
      : {}),
  };
  return { kept: kept.relays.length || kept.stun.length || kept.turn ? kept : undefined, wrong };
}

/* a change that waits for OK: a setting, the level it is made at, and what it is set to there (undefined takes it
   away there) */
export interface Staged {
  level: LevelName;
  key: string;
  value: string | boolean | undefined;
}

export const stagedKey = (level: LevelName, key: string): string => level + ' ' + key;

/* what a level sets of a setting, with the changes that wait for OK */
export function valueWith(
  staged: ReadonlyMap<string, Staged>,
  level: LevelName,
  key: string,
): string | boolean | undefined {
  const waiting = staged.get(stagedKey(level, key));
  if (waiting) {
    return waiting.value;
  }
  const setting = settingNow(key);
  return setting ? valueAt(level, setting) : undefined;
}
/* the setting of a key while the rows are made: looked up in the list rowsOf made once, rather than in the whole list
   made again for every key, which made the dialog take seconds to open and to change pages (Peter, 2026-12-21) */
let settingNow: (key: string) => Setting | undefined = settingOf;

/* The secrets the entries of a list hold, as the secret columns keep them for each entry: what each is kept by, and
   those you or the host instance hold, with the changes that wait for OK. */
function entrySecrets(
  setting: { readonly columns?: readonly EntryColumn[]; readonly secretsAs?: string },
  value: string | boolean,
): Pick<SettingRow, 'secretsAs' | 'secretsSet' | 'secretsLocked'> {
  const prefix = setting.secretsAs ?? '';
  const secret = (setting.columns ?? []).filter(column => column.kind === 'secret');
  if (!prefix || !secret.length) {
    return {};
  }
  const set = entryIdsIn(value).flatMap(id =>
    secret
      .map(column => `${prefix}${column.key}_${id}`)
      .filter(key =>
        (['user', 'host'] as const).some(level => {
          const held = valueWith(stagedNow, level, key);
          return held === true || (typeof held === 'string' && held !== '');
        }),
      ),
  );
  /* a storage that keeps no secret, as the online version's, says why: the tokens' fields are then not to be changed */
  const locked = secretsLockedWhy();
  return { secretsAs: prefix, secretsSet: set, ...(locked ? { secretsLocked: locked } : {}) };
}

/* the changes that wait for OK while the rows are made */
let stagedNow: ReadonlyMap<string, Staged> = new Map();

/* the rows of every page, as they hold with the changes that wait for OK */
export function rowsOf(
  staged: ReadonlyMap<string, Staged>,
  level: LevelName,
  levels: readonly LevelName[],
  pages: readonly string[],
): Array<SettingRow & { page: string }> {
  stagedNow = staged;
  const all = settings();
  const byKey = new Map(all.map(one => [one.key, one]));
  settingNow = key => byKey.get(key) ?? settingOf(key);
  try {
    return rowsWith(staged, level, levels, pages, all);
  } finally {
    settingNow = settingOf;
  }
}
function rowsWith(
  staged: ReadonlyMap<string, Staged>,
  level: LevelName,
  levels: readonly LevelName[],
  pages: readonly string[],
  all: readonly Setting[],
): Array<SettingRow & { page: string }> {
  /* the tools Settings > Tools has a row for, once for every row that asks which need it */
  const tools = toolRows();
  /* what holds of each key, worked out once while the rows are made */
  const held = new Map<string, { value: string | boolean; from: string }>();
  const holds = (key: string): { value: string | boolean; from: string } => {
    const known = held.get(key);
    if (known) {
      return known;
    }
    const now = holdsNow(key);
    held.set(key, now);
    return now;
  };
  const holdsNow = (key: string): { value: string | boolean; from: string } => {
    /* a tool that does not run where Plicea does is off, whatever a level says */
    if (key.startsWith(TOOL_KEY) && notHereSaid(key.slice(TOOL_KEY.length), tools)) {
      return { value: false, from: 'Default' };
    }
    for (const one of [...levels].reverse()) {
      const value = valueWith(staged, one, key);
      if (value !== undefined) {
        return { value, from: LEVEL_NAMES[one] };
      }
    }
    const setting = present(settingNow(key), 'settingNow(key)');
    /* the agent's settings have no default: nothing holds of them where no level sets them */
    return { value: setting.fallback, from: agentSettingOf(key) ? NOT_SET_FROM : 'Default' };
  };
  /* the connection that holds, with the changes that wait for OK, which says which of the agent's settings are used */
  const connection = String(holds(AGENT_CONNECTION).value);
  const api = String(holds(AGENT_API).value);
  const keys = new Map<string, string[]>();
  for (const setting of all) {
    if (setting.kind === 'key') {
      const value = holds(setting.key).value;
      if (typeof value === 'string' && value) {
        keys.set(value, [...(keys.get(value) ?? []), setting.label]);
      }
    }
  }
  /* the Tools as the feature says they show, the change that waits for OK included */
  const structured = holds(TOOLS_VIEW).value === STRUCTURED;
  const shown = all
    /* the author of commits is the online version's alone: a page of its own named Git, as the administration portal's, does
       not show it */
    .filter(
      setting =>
        !setting.listedIn &&
        pages.includes(setting.page) &&
        (setting.page !== PAGES.git || visitsClone()) &&
        (setting.page !== PAGES.updates || inApp()) &&
        usedWith(setting.key, connection, api),
    )
    .map(setting => {
      const now = holds(setting.key);
      return {
        key: setting.key,
        page: setting.page,
        label: setting.label,
        ...(setting.about ? { about: setting.about } : {}),
        kind: setting.kind,
        ...(setting.options ? { options: setting.options } : {}),
        ...(setting.placeholder ? { placeholder: setting.placeholder } : {}),
        ...(setting.columns ? { columns: setting.columns, ...entrySecrets(setting, now.value) } : {}),
        ...(setting.draws ? { draws: setting.draws } : {}),
        ...(setting.whileOff ? { whileOff: setting.whileOff } : {}),
        value: now.value,
        from: now.from,
        setHere: valueWith(staged, level, setting.key) !== undefined,
        clashes:
          setting.kind === 'key' && typeof now.value === 'string'
            ? (keys.get(now.value) ?? []).filter(label => label !== setting.label)
            : [],
        ...(setting.beside ? { besideOf: setting.beside } : {}),
        ...(setting.below ? { belowOf: setting.below } : {}),
        ...(setting.under ? { under: setting.under } : {}),
        ...(setting.shownWhen ? { shownWhen: setting.shownWhen } : {}),
        ...(setting.note ? { note: setting.note } : {}),
        ...(setting.tip ? { tip: setting.tip } : {}),
        ...(setting.tag ? { tag: setting.tag } : {}),
        ...(structured && setting.foundBy ? { foundBy: setting.foundBy } : {}),
        ...(setting.found
          ? {
              found: {
                ...setting.found,
                settings: Object.fromEntries(
                  all.flatMap(one => {
                    const key = ownKeyOf(present(setting.found, 'setting.found').tool, one.key);
                    return key ? [[key, holds(one.key).value]] : [];
                  }),
                ),
              },
            }
          : {}),
        ...agentRow(setting.key, level),
        ...neededRow(setting.key, holds, tools),
        ...(setting.key === TOOL_LOCATIONS ? locationsRow(staged, level, levels, holds) : {}),
      };
    });
  /* a setting drawn beside another, as a tool's version beside whether it is used, goes on that one's row; a tool's own
     settings go in its panel, under its row */
  return withPanels(
    shown
      .filter(one => !one.besideOf && !one.belowOf)
      .map(one => {
        const beside = shown.find(other => other.besideOf === one.key);
        const below = shown.find(other => other.belowOf === one.key);
        return { ...one, ...(beside ? { beside } : {}), ...(below ? { below } : {}) };
      }),
  );
}

/* what the row of the tool locations says: the list its two settings make as they hold, the more specific of the levels
   that say them, and why the level that is chosen cannot set them */
function locationsRow(
  staged: ReadonlyMap<string, Staged>,
  level: LevelName,
  levels: readonly LevelName[],
  holds: (key: string) => { value: string | boolean; from: string },
): Pick<SettingRow, 'value' | 'from' | 'setHere' | 'locked' | 'note'> {
  const changing = staged.get(stagedKey(level, TOOL_LOCATIONS))?.value;
  const names = levels.map(one => LEVEL_NAMES[one]);
  const says = LOCATION_KEYS.map(key => ({ key, ...holds(key), ...agentRow(key, level) }));
  const held = Object.fromEntries(says.map(one => [one.key, String(one.value)])) as Record<LocationKey, string>;
  const locked = says.find(one => one.locked)?.locked;
  const note = says.find(one => one.note)?.note;
  return {
    value: listOf(held, typeof changing === 'string' ? changing : undefined),
    from: says
      .map(one => one.from)
      .reduce((most, one) => (names.indexOf(one) > names.indexOf(most) ? one : most), says[0]?.from ?? ''),
    setHere: LOCATION_KEYS.some(key => valueWith(staged, level, key) !== undefined),
    ...(locked ? { locked } : {}),
    ...(note ? { note } : {}),
  };
}

/* whether a setting is shown with the connection that holds: a setting of the agent's that belongs to one connection is
   hidden while another one, or none, is chosen, as the API key while the connection is a coding agent through ACP; one
   that belongs to one API, as Anthropic's server tools, is hidden while another API, or none, is chosen */
const usedWith = (key: string, connection: string, spoken: string): boolean => {
  const setting = agentSettingOf(key);
  const when = setting?.when;
  if (setting?.api && setting.api !== spoken) {
    return false;
  }
  return !when || when === connection || (when === 'any' && connection !== '');
};

/* A tool that does not run where Plicea does cannot be switched on, and its switch says why (Peter, 2026-12-22). A tool that is on and that another tool that is on cannot run without cannot be switched off (Peter, 2026-12-21):
   its switch says which need it, as the dialog holds them now, changes that wait for OK included. */
function neededRow(
  key: string,
  holds: (key: string) => { value: string | boolean },
  tools: ReturnType<typeof toolRows>,
): Pick<SettingRow, 'locked'> {
  if (!key.startsWith(TOOL_KEY)) {
    return {};
  }
  const notHere = notHereSaid(key.slice(TOOL_KEY.length), tools);
  if (notHere) {
    return { locked: notHere };
  }
  if (holds(key).value === false) {
    return {};
  }
  const by = neededBy(key.slice(TOOL_KEY.length), name => holds(TOOL_KEY + name).value !== false, tools);
  return by.length
    ? { locked: `${by.join(', ')} cannot run without it: switch ${by.length > 1 ? 'those' : 'that'} off first.` }
    : {};
}

/* what a row of the agent's settings says: why the level that is chosen cannot set it, and that a file sets it at a
   level where it is not used */
function agentRow(key: string, level: LevelName): Pick<SettingRow, 'locked' | 'note'> {
  const agent = levelledSettingOf(key);
  if (!agent) {
    return {};
  }
  const locked = notSettableWhy(key, level) || (agent.secret ? secretsLockedWhy() : '');
  const setting = present(settingOf(key), 'settingOf(key)');
  /* a project's file can say what its level cannot set, as a clone of a project made elsewhere: it is not used */
  const ignored = (['project', 'workspace'] as const).find(
    one => !settableAt(key, one) && ownValueAt(one, setting) !== undefined,
  );
  const notes = [...(ignored ? [`Set in the ${LEVEL_NAMES[ignored].toLowerCase()}’s file, and not used there.`] : [])];
  return { ...(locked ? { locked } : {}), ...(notes.length ? { note: notes.join(' ') } : {}) };
}
