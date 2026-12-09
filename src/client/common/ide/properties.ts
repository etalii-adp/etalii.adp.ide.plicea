/* The Properties tool window: a property grid for the selected item or the selected part of a tool. */
import { h } from 'preact';
import { draw } from '../dom';
import { body } from './docks';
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
import { inspected } from './open';
import { portal } from './portal';
import { Properties } from './properties.tsx';
import { repaint, repaintAll } from './repaint';
import { state } from './state';
import { act, project, refused } from './storage';
import type { Falsy, Item, PropGroup, PropRow, PropSheet } from './types';
import { capital } from '../../../storage/text';
import type { Vcs } from '../../../storage';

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
function nodeProps(item: Item): PropSheet {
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
  const mine = project.status.problems.filter(problem => problem.item === item);
  const general: PropGroup = [
    'General',
    [
      ['Name', { name: 1, lock: !!lockedBy }],
      ['Kind', KINDS[item.kind].label],
      ['ID', item.id],
      ['Icon', { icon: 1, lock: !!lockedBy }],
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
      ? portal.properties.linkedOf(item)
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
  const git: PropGroup = [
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
    groups: [general, portal.properties.propertiesOf(item), storage, linked, git, problems],
  };
}

/* The Properties are drawn again for something that arrived, as for anything else: the sheet of one thing keeps its
   elements while it is drawn again, so a field somebody types in keeps what they typed, and the place in it, until
   they leave it (FR-020, dom.ts draw). */
export function showArrivedInProps(): void {
  repaint('properties');
}

/* nothing to wire any more: what arrived is drawn at once */
export function mountProps(): void {}

/* The sheet's elements are made new only for another thing: another selected item, or another part of a tool */
const sheets = new WeakMap<PropSheet, number>();
let sheetsMade = 0;
const sheetKey = (item: Item, sheet: PropSheet | null): string => {
  if (!sheet) return item.id;
  let made = sheets.get(sheet);
  if (made === undefined) sheets.set(sheet, (made = ++sheetsMade));
  return `${item.id} ${made}`;
};

/* Draws the sheet of the selected item, or of the part of a tool that was picked: the Properties as a part
   (etalii.adp spec 109, T046). It reads the selection, the sheet that was picked, the counter a tool raises when its
   sheet changed (host.window.redraw) and the stores a sheet is made of. */
export function renderProps(): void {
  void state.redrawn.sheet;
  const item = state.selected;
  draw(
    body('properties'),
    h(Properties, {
      key: sheetKey(item, state.inspected),
      sheet: inspected() || nodeProps(item),
      item,
      on: {
        /* a name the storage does not take is put back, with the reason */
        rename: field => {
          project.solution.rename(item, field.value.trim()).then(repaintAll, (error: unknown) => {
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
          project.levels.setShowAll(item, on).then(repaintAll, refused);
        },
        ref: ref => {
          void act(project.solution.setRef(item, ref)).then(repaintAll);
        },
      },
    }),
  );
}
