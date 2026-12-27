/* The Settings dialog, as IntelliJ has its Settings: the pages in a tree at the left, with a field that searches every
   setting, and the page that is chosen at the right. Appearance and Keymap are set at a level (layered.ts): the host
   instance, the user, the workspace or the project, chosen at the top of the page, and each setting says which level
   what holds of it comes from. Nothing is kept until OK, and Cancel keeps nothing.
   "Collaboration" (spec 102, FR-044, research R11) is the signalling relays, the STUN servers and a TURN server a
   collaboration connects through, kept as the person's other settings are, in the browser or in the account. What is
   left empty is the deployment's, or else the default. */
import { inApp } from './app';
import { h, type ComponentChild } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { looks, personal } from '../../../storage';
import { visitsClone } from '../connect';
import { DEFAULT_STUN } from '../../../storage/collaborate/wire';
import { $ } from '../dom';
import { dialog, toast } from '../popups';
import { entryIdsIn } from '../settings/entries';
import type { EntryColumn } from '../../contract/types';
import { keyOf } from '../keys';
import { pagePortal, type OwnSettings } from './portal';
import {
  AGENT_CONNECTION,
  agentSettingOf,
  AGENT_API,
  levelledSettingOf,
  locationsIn,
  notSettableWhy,
  settableAt,
} from '../../../storage/rules';
import {
  actOn,
  LEVEL_NAMES,
  LEVELS,
  lockedWhy,
  neededBy,
  notHereSaid,
  onLayersChanged,
  ownKeyOf,
  toolRows,
  TOOL_KEY,
  ownValueAt,
  PAGES,
  secretsLockedWhy,
  toolPages,
  TOOLS_VIEW,
  STRUCTURED,
  setAt,
  settings,
  PAGE_ABOUT,
  settingOf,
  valueAt,
  whereOf,
  type LevelName,
  type Setting,
} from './layered';
import { SettingsDialog } from '../settings/dialog.tsx';
import { categoriesOf } from '../settings/structured';
import { NOT_SET_FROM, withPanels, type SettingRow } from '../settings/dialog';
import { CollaborationSettings } from './settings.tsx';
import type { CollaborationShown } from './settings-shared';
import { listOf, LOCATION_KEYS, placesOf, TOOL_LOCATIONS, type LocationKey } from './tool-locations';
import { failed } from './failed';
import { openedProject, pageStorage } from './storage';
import { present } from '../../../platform/present';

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
interface Staged {
  level: LevelName;
  key: string;
  value: string | boolean | undefined;
}

const stagedKey = (level: LevelName, key: string): string => level + ' ' + key;

/* what a level sets of a setting, with the changes that wait for OK */
function valueWith(staged: ReadonlyMap<string, Staged>, level: LevelName, key: string): string | boolean | undefined {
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
function rowsOf(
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

/* Changes the tool locations at a level: each of its two settings that the list says otherwise than it holds waits for
   OK, and the list with them, which keeps an entry whose place is not typed yet; without a list, both are taken away. */
function stageLocations(staged: Map<string, Staged>, level: LevelName, list: string | undefined): void {
  const stage = (key: string, value: string | undefined): void => {
    staged.set(stagedKey(level, key), { level, key, value });
  };
  const levels = shownHere().levels;
  const heldAt = (key: string, below: readonly LevelName[]): string | boolean | undefined =>
    [...below].reverse().flatMap(one => valueWith(staged, one, key) ?? [])[0];
  stage(TOOL_LOCATIONS, list);
  const said = list === undefined ? undefined : placesOf(list);
  for (const key of LOCATION_KEYS) {
    const value = said?.[key];
    if (value === undefined) {
      stage(key, undefined);
    } else if (value !== locationsIn(heldAt(key, levels)).join('\n')) {
      /* none at all where a less specific level lists some is kept as an empty line: nothing would leave those */
      const inherited = heldAt(key, levels.slice(0, levels.indexOf(level))) !== undefined;
      stage(key, value || (inherited ? '\n' : undefined));
    }
  }
}

/* whether a setting is shown with the connection that holds: a setting of the agent's that belongs to one connection is
   hidden while another one, or none, is chosen, as the API key while the connection is a coding agent through ACP; one
   that belongs to one API, as Anthropic's server tools, is hidden while another API, or none, is chosen */
const usedWith = (key: string, connection: string, api: string): boolean => {
  const setting = agentSettingOf(key);
  const when = setting?.when;
  if (setting?.api && setting.api !== api) {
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

/* the pages and the levels the dialog shows on this page: everything, where the page says nothing less */
const shownHere = (): {
  pages: readonly string[];
  levels: readonly LevelName[];
  sections?: () => readonly OwnSettings[];
} =>
  pagePortal().settings ?? {
    /* the author of commits is a page of the online version on a clone alone: elsewhere git's own configuration says it */
    pages: [
      PAGES.appearance,
      PAGES.keymap,
      PAGES.canvas,
      PAGES.tools,
      PAGES.features,
      ...toolPages(),
      PAGES.collaboration,
      PAGES.agent,
      ...(visitsClone() ? [PAGES.git] : []),
      ...(inApp() ? [PAGES.updates] : []),
    ],
    levels: LEVELS,
  };

/* what a setting comes to on a page that has no project open */
const NOTHING = { said: '', ok: true };

/* The dialog's body: it keeps the page, the search and the level that is chosen, and the changes that wait for OK in
   staged, which OK reads. */
const Body = ({
  staged,
  collaboration,
  first,
  words,
  own,
}: {
  staged: Map<string, Staged>;
  collaboration: CollaborationShown;
  first: string;
  words: string;
  own: readonly OwnSettings[];
}): ComponentChild => {
  const { pages, levels } = shownHere();
  const [page, setPage] = useState(pages.includes(first) ? first : present(pages[0], 'pages[0]'));
  const [category, setCategory] = useState<string>();
  const [sought, seek] = useState(words);
  const [level, setLevel] = useState<LevelName>(
    levels.length === 1
      ? present(levels[0], 'levels[0]')
      : first === PAGES.tools && !words && !lockedWhy('project')
        ? 'project'
        : 'user',
  );
  const [, redraw] = useState(0);
  /* the rows follow what the storage tells while the dialog is open: after Reload, a tool added to a place has its
     row and one taken out of it has none, without the dialog being opened again (Peter, 2026-12-21) */
  useEffect(
    () =>
      onLayersChanged(() => {
        redraw(count => count + 1);
      }),
    [],
  );
  const rows = rowsOf(staged, level, levels, pages);
  return h(SettingsDialog, {
    shown: {
      pages,
      page,
      category,
      about: sought ? '' : (PAGE_ABOUT[page] ?? ''),
      sought,
      levels: levels.map(one => ({ id: one, name: LEVEL_NAMES[one], where: whereOf(one), locked: lockedWhy(one) })),
      level,
      rows,
      ...(rows.some(row => row.foundBy) ? { structured: { page: PAGES.tools, categories: categoriesOf(rows) } } : {}),
      sections: pages.includes(PAGES.collaboration)
        ? [
            {
              page: PAGES.collaboration,
              words: COLLABORATION_WORDS,
              about:
                'How the pages of a shared drawing find each other. Leave a field empty for the default it shows. Kept as your own settings, in this browser and in your account.',
              content: h(CollaborationSettings, collaboration),
            },
            ...own.map(one => one.section),
          ]
        : own.map(one => one.section),
    },
    on: {
      page: (one, below) => {
        seek('');
        setPage(one);
        setCategory(below);
        /* the tools are the project's: their page keeps its changes there, where the project can be written; from one
           category of them to the next the level that was chosen stays */
        if (one === PAGES.tools && page !== PAGES.tools && levels.includes('project') && !lockedWhy('project')) {
          setLevel('project');
        }
        /* how a person works with Plicea is theirs, unless they choose to set it for more */
        if (one === PAGES.features && levels.includes('user')) {
          setLevel('user');
        }
      },
      seek,
      level: one => {
        setLevel(one as LevelName);
      },
      change: (key, value) => {
        if (key === TOOL_LOCATIONS) {
          stageLocations(staged, level, typeof value === 'string' ? value : undefined);
          redraw(count => count + 1);
          return;
        }
        /* "Not set", or a field left empty, takes an agent's setting away at the level: none has an empty value */
        if (value === '' && levelledSettingOf(key)) {
          value = undefined;
        }
        /* what is set of a setting only a person sets while the dialog shows another level, as the program a tool
           installed for it, is the person's (etalii.adp spec 126, FR-024) */
        const at = settableAt(key, level) || !levels.includes('user') ? level : 'user';
        staged.set(stagedKey(at, key), { level: at, key, value });
        redraw(count => count + 1);
      },
      record: keyOf,
      found: ({ tool, key, settings: held }) =>
        openedProject()?.tools.found(tool, key, held) ?? Promise.resolve(NOTHING),
      fetch: ({ tool, key, settings: held }, progress) =>
        openedProject()?.tools.fetch(tool, key, held, progress) ?? Promise.resolve(''),
      cancelFetch: ({ tool, key }) => openedProject()?.tools.cancelFetch(tool, key) ?? Promise.resolve(),
      remove: ({ tool, key, settings: held }) => openedProject()?.tools.remove(tool, key, held) ?? Promise.resolve(),
      act: key =>
        actOn(key).then(
          () => {
            toast('The places tools are found in were read again.');
          },
          (error: unknown) => {
            failed(`That could not be done: ${(error as Error).message}`);
          },
        ),
    },
  });
};

/* keeps the changes that waited for OK, all at once, so that each holds here before the storage answers, and says
   what could not be kept */
async function keep(staged: ReadonlyMap<string, Staged>): Promise<void> {
  await Promise.all(
    [...staged.values()].map(async ({ level, key, value }) => {
      const setting = settingOf(key);
      /* the list of the tool locations is kept as its two settings, which wait beside it */
      if (!setting || key === TOOL_LOCATIONS) {
        return;
      }
      try {
        await setAt(level, setting, value);
      } catch (error) {
        failed(
          `${setting.label} was not kept at ${LEVEL_NAMES[level]}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }),
  );
}

/* the name this browser keeps the size of the Settings dialog under */
const SIZE_KEPT = 'settings-dialog-size';

/* opens the Settings dialog, at a page where one is named, and searched for words where some are given; `done` is
   called once what a person changed is kept */
export function openSettings(page: string = PAGES.appearance, words = '', done?: () => void): void {
  const now = personal.get().collaborate;
  const deployed = pageStorage().identity.collaborateDefaults;
  const staged = new Map<string, Staged>();
  /* the pages of the page's own, made once with the dialog, so that their fields keep what was typed, and what OK
     does with them */
  const sections = shownHere().sections?.() ?? [];
  dialog(
    'Settings',
    h(Body, {
      staged,
      own: sections,
      first: page,
      words,
      collaboration: {
        relays: (now?.relays ?? []).join('\n'),
        stun: (now?.stun ?? []).join('\n'),
        turnUrl: now?.turn?.url ?? '',
        turnName: now?.turn?.username ?? '',
        turnSecret: now?.turn?.credential ?? '',
        defaults: {
          relays: deployed?.relays?.length ? deployed.relays.join('\n') : 'Public Nostr relays',
          stun: (deployed?.stun?.length ? deployed.stun : DEFAULT_STUN).join('\n'),
          turn: deployed?.turn?.url ?? 'None',
        },
      },
    }),
    'OK',
    form => {
      void keep(staged).then(done);
      for (const one of sections) {
        one.accept?.(form);
      }
      if (!shownHere().pages.includes(PAGES.collaboration)) {
        return;
      }
      const read = (id: string) => $<HTMLInputElement>(id, form).value;
      const { kept, wrong } = collaborationOf({
        relays: read('#set-relays'),
        stun: read('#set-stun'),
        turnUrl: read('#set-turn'),
        turnName: read('#set-turn-name'),
        turnSecret: read('#set-turn-secret'),
      });
      if (JSON.stringify(kept) !== JSON.stringify(personal.get().collaborate)) {
        personal.set({ collaborate: kept });
      }
      if (wrong.length) {
        toast(`Not kept, as no address of its kind: ${wrong.join(', ')}`);
      }
    },
    'Cancel',
    undefined,
    {
      wide: true,
      sizeKept: {
        get: () => {
          const kept = looks.get(SIZE_KEPT) as { width?: unknown; height?: unknown } | null;
          return kept && typeof kept.width === 'number' && typeof kept.height === 'number'
            ? { width: kept.width, height: kept.height }
            : null;
        },
        set: size => {
          looks.set(SIZE_KEPT, size);
        },
      },
    },
  );
}

/* what the field that searches the settings finds this section by, beside the name of its page */
export const COLLABORATION_WORDS = [
  'Signalling relays',
  'Nostr',
  'STUN servers',
  'TURN server',
  'Name at the TURN server',
  'Credential at the TURN server',
  'Shared drawing',
  'Connection',
] as const;
