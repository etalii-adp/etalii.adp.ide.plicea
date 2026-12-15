/* The sheet of an item that the Properties tool window (ide-properties) shows: what it is, how it is stored, where it
   comes from, and what git and validation say of it; and what the controls of that sheet do. */
import { iconPick, setMode } from './explorer';
import { iconColour, KINDS } from './kinds';
import {
  embedded,
  fileOf,
  filesOf,
  AS_CHECKED_OUT,
  linkOf,
  storedAsFiles,
  ownerOf,
  path,
  lockedWhy,
  repositoryOf,
  tabOf,
  unwritable,
} from './model';
import { portal } from './portal';
import { problemsPart } from './given-parts';
import { toolHost } from './tool-host';
import { act, project, refused } from './storage';
import type { Falsy, Item, PropActions, PropGroup, PropRow, PropSheet } from './types';
import { capital } from '../../../storage/text';
import type { Vcs } from '../../../storage';
import { gitPart } from './given-parts';

/* what git says of an item, in words */
const STATUS: Record<Vcs, string> = {
  M: 'Modified',
  A: 'Added, not committed',
  D: 'Deleted',
  R: 'Renamed',
  U: 'Not tracked by git',
  C: 'In conflict',
};

const present = <T>(list: (T | Falsy)[]): T[] => list.filter(Boolean) as T[];

/* the sheet of an item: what it is, what its tool says of its kind alone, how it is stored, where it comes from, and
   what git and validation say of it */
export function sheetOf(item: Item): PropSheet {
  const tab = tabOf(item);
  if (tab)
    return {
      icon: item.icon ?? 'file',
      colour: 'muted',
      title: item.name,
      subtitle: tab,
      groups: [[tab, [['Name', item.name]]]],
    };
  if (item.pseudo) {
    const owner = ownerOf(item);
    const what = item.entries ? 'Folder' : 'File';
    return {
      icon: item.entries ? 'folder' : 'file',
      colour: 'muted',
      title: item.name,
      subtitle: what,
      groups: [
        [
          what,
          [
            ['Name', item.name],
            ['Path on disk', path(item)],
            ['Ignored by git', item.ignored ? 'Yes' : 'No'],
            ['Belongs to', owner.name],
          ],
        ],
        [
          'Purpose',
          [
            [
              'Holds',
              (item.entries ? '' : project.content.file(owner, fileOf(item))?.holds) ||
                'Part of the stored form of ' + owner.name,
            ],
          ],
        ],
      ],
    };
  }
  const level = linkOf(item);
  const box = !!item.children;
  const lockedBy = lockedWhy(item);
  const mine = problemsPart()
    .now()
    .filter(problem => problem.item === item);
  /* what the tool of the item says of it; a key of its entry it shows in a row of its own, by the same title, is not
     shown again among the general ones (the base layer of NATO Vector Graphics data, chosen as GeoJSON data's is) */
  const own = portal.properties.propertiesOf(item, toolHost);
  const owned = new Set(own ? own[1].map(row => row[0]) : []);
  const general: PropGroup = [
    'General',
    [
      ['Name', { name: 1, lock: !!lockedBy }],
      ['Kind', KINDS[item.kind].label],
      ['ID', item.id],
      ['Icon', { icon: 1, lock: !!lockedBy }],
      ...entryRows(item, !!lockedBy).filter(row => !owned.has(row[0])),
    ],
  ];
  const storage: PropGroup = [
    'Storage',
    present<PropRow>([
      ['Path on disk', path(item)],
      [
        'Stored as',
        embedded(item) && item.parent
          ? 'Inside ' + filesOf(item.parent)[0] + ' of ' + item.parent.name
          : storedAsFiles(item)
            ? filesOf(item).length + ' files in a folder'
            : box
              ? 'Folder with a .adp file'
              : 'One file',
      ],
      box && ['View as', { mode: 1 }],
      box && ['Show all files', { all: 1 }],
      ['Settings from', item.mode || item.own ? '.adp, overridden by .user.adp' : '.adp'],
      /* a file that is read-only on disk says so where what a link brings says where it is from */
      !!unwritable(item) && ['Access', unwritable(item)!],
    ]),
  ];
  /* a link says it of itself, and what is under one says where it comes from */
  const linked: PropGroup | false =
    level === item
      ? portal.properties.linkedOf(item, toolHost)
      : !!level?.link && [
          'Linked repository',
          [
            ['Repository', repositoryOf(level.link)],
            ...(level.link.root ? [['Folder', level.link.root] satisfies PropRow] : []),
            ['Branch or tag', level.link.ref || AS_CHECKED_OUT],
            ...(level.link.resolved ? [['Resolved commit', level.link.resolved] satisfies PropRow] : []),
            ['Access', 'Read-only, from ' + level.name],
          ],
        ];
  /* only where a tool holds git (page-parts.ts) */
  const git: PropGroup | false = !!gitPart() && [
    'Git',
    [
      ['Status', item.vcs ? STATUS[item.vcs] : 'Unchanged'],
      ['Branch', level?.link ? level.link.ref || project.git.branch : project.git.branch],
      ['Last change', item.lastChange ?? ''],
    ],
  ];
  const problems: PropGroup | false = mine.length > 0 && [
    'Problems',
    mine.map((problem): PropRow => [capital(problem.severity), problem.message, problem.severity === 'error' ? 1 : 0]),
  ];
  return {
    icon: item.icon || KINDS[item.kind].icon,
    colour: iconColour(item),
    title: item.name,
    subtitle: KINDS[item.kind].label,
    groups: [general, own, storage, linked, git, problems],
  };
}

/* The keys the kind of a file item lets its entry carry (etalii.adp spec 117, FR-016, FR-028), as the version of NVG a
   NATO Vector Graphics file is read as: a row each, kept in the entry of the item in the .adp of its level. One of
   some is chosen from a list, which can also leave it not set, as where it only overrides a setting of the tool; another
   is typed. */
function entryRows(item: Item, lock: boolean): PropRow[] {
  const keys = KINDS[item.kind]?.entryKeys ?? [];
  if (!keys.length || item.children) return [];
  return keys.map(({ key, choices, title }): PropRow => {
    const field = item.entryKeys?.[key] ?? '';
    const set = (value: string): void => {
      if (value !== field) void act(project.solution.setEntryKey(item, key, value));
    };
    return [
      title || capital(key),
      choices.length
        ? { field, set, lock, options: [['', 'Not set'], ...choices.map(choice => [choice, choice] as const)] }
        : { field, set, lock },
    ];
  });
}

/* What the Properties tool window (ide-properties) asks of an item's sheet: what its controls do */
export function actionsOf(item: Item): PropActions {
  return {
    /* a name the storage does not take is put back, with the reason */
    rename: field => {
      project.solution.rename(item, field.value.trim()).catch((error: unknown) => {
        refused(error);
        field.value = item.name;
      });
    },
    icon: button => {
      const rect = button.getBoundingClientRect();
      iconPick(item, rect.left - 120, rect.bottom + 3);
    },
    mode: mode => void setMode(item, mode),
    all: on => {
      project.levels.setShowAll(item, on).catch(refused);
    },
    ref: ref => {
      void act(project.solution.setRef(item, ref));
    },
  };
}
