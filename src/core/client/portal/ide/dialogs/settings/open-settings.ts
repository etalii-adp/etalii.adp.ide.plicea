/* Opens the settings, and keeps what is changed in them until it is applied. */
import { type Staged, collaborationOf, rowsOf, stagedKey, valueWith } from '../settings';
import { LEVELS, LEVEL_NAMES, type LevelName, PAGES, PAGE_ABOUT } from '../layered/setting';
import { LOCATION_KEYS, TOOL_LOCATIONS, placesOf } from '../../app/tool-locations';
import { levelledSettingOf, locationsIn, settableAt } from '../../../../../storage/rules';
import { type OwnSettings, pagePortal } from '../../window/portal';
import { lockedWhy, onLayersChanged, setAt, settingOf, toolPages, whereOf } from '../layered/apply-layered';
import { visitsClone } from '../../../connect';
import { inApp } from '../../app/app';
import type { CollaborationShown } from '../settings-shared';
import { type ComponentChild, h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { present } from '../../../../../platform/present';
import { SettingsDialog } from '../../../settings/settings-dialog.tsx';
import { categoriesOf } from '../../../settings/structured';
import { CollaborationSettings } from '../settings.tsx';
import { keyOf } from '../../../keys/default-keys';
import { pageStorage, projectIfOpen } from '../../storage';
import { actOn } from '../layered';
import { dialog, toast } from '../../../dialogs/popups';
import { failed } from '../../failed';
import { looks, personal } from '../../../../../storage';
import { DEFAULT_STUN } from '../../../../../storage/collaborate/wire';
import { $ } from '../../../dom';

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
        projectIfOpen()?.tools.found(tool, key, held) ?? Promise.resolve(NOTHING),
      fetch: ({ tool, key, settings: held }, progress) =>
        projectIfOpen()?.tools.fetch(tool, key, held, progress) ?? Promise.resolve(''),
      cancelFetch: ({ tool, key }) => projectIfOpen()?.tools.cancelFetch(tool, key) ?? Promise.resolve(),
      remove: ({ tool, key, settings: held }) => projectIfOpen()?.tools.remove(tool, key, held) ?? Promise.resolve(),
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
