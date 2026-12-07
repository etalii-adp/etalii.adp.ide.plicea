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

/* true while something that arrived waits to be shown until nobody is in a field of the Properties */
let waiting = false;

/* The Properties are drawn again for something that arrived, not for something done in them. A field somebody is in is
   not taken away under them: a field that is removed commits what was typed in it so far and loses the focus. They are
   drawn when the focus leaves them, or with the next thing done in them. */
export function showArrivedInProps(): void {
  if (body('properties').contains(document.activeElement)) waiting = true;
  else repaint('properties');
}

/* wires the Properties, once: what arrived while somebody was in a field is drawn when they leave the Properties */
export function mountProps(): void {
  const panel = body('properties');
  /* the window losing the focus leaves the field as it is: nobody left it */
  panel.addEventListener('focusout', event => {
    if (waiting && !panel.contains(event.relatedTarget as Node | null) && !panel.contains(document.activeElement))
      repaint('properties');
  });
}

/* how often the sheet was drawn */
let draws = 0;

/* Draws the sheet of the selected item, or of the part of a tool that was picked. Every draw is of new elements (its
   key): a field that showed is taken away, which commits what was typed in it, and that is what showArrivedInProps
   waits with. */
export function renderProps(): void {
  const item = state.selected;
  waiting = false;
  draw(
    body('properties'),
    h(Properties, {
      key: ++draws,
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
