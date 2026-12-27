/* The menu of an item of the hierarchy. */
import type { Item } from '../types';
import { type MenuEntry, copy } from '../../popups';
import { pagePortal } from '../portal';
import { KEYS } from '../../keys/default-keys';
import { openInRightSplit } from '../splits';
import {
  adoptEntries,
  changed,
  changedFiles,
  collaborateEntry,
  convertEntries,
  folderFor,
  gitOfFile,
  keptName,
  newEntries,
  newFile,
  noteEntries,
  openInOf,
  saveAsEntry,
  toolEntries,
} from './adopt-entries';
import {
  AS_CHECKED_OUT,
  isBox,
  linkOf,
  lockedWhy,
  modeOf,
  onDisk,
  ownerOf,
  refsOf,
  rootItem,
  showAll,
  unwritable,
} from '../model';
import { asFile, fileOf, tabOf } from '../model/shown-items';
import { levelOf, openDoc, pick } from '../open';
import { iconPick, linkRepo, move, moveBy, remove, rename, renameFile, setMode, stepRefused } from '../explorer';
import { SETTINGS_FILE } from '../../../../storage/rules/names-and-paths';
import { act, openedProject, refused } from '../storage';
import { viewsOf } from '../views';
import { toolHost } from '../tool-host';
import { gitPart, linksPart } from '../given-parts';
import { $, $maybe } from '../../dom';
import { acceptsPick } from '../accepts';
import { show } from '../docks';

/* the context menu of an item: what it offers depends on the item */
/* opens the item in the group right of the active one, as IntelliJ's Open in Right Split (splits.ts) */
function rightSplitEntry(item: Item): MenuEntry[] {
  return pagePortal().guest
    ? []
    : [
        {
          label: 'Open in Right Split',
          shortcut: KEYS.openInRightSplit,
          action: () => {
            openInRightSplit(item);
          },
        },
      ];
}
/* The menu of an item. */
export function shellMenu(item: Item): MenuEntry[] {
  if (item.pseudo) {
    const at = folderFor(item);
    const locked = lockedWhy(item);
    return [
      /* a file of the File System view, or a folder of files, as an IDE's project view has them (Peter, 2026-12-15) */
      !tabOf(item) && {
        label: 'New',
        icon: 'plus',
        disabled: locked,
        submenu: [
          {
            label: 'File',
            icon: 'file',
            action: () => {
              newFile(at.owner, at.folder);
            },
          },
        ],
      },
      {
        label: 'Open',
        shortcut: KEYS.open,
        action: () => {
          openDoc(item);
        },
      },
      ...rightSplitEntry(item),
      ...openInOf(item),
      ...convertEntries(item),
      ...adoptEntries(item),
      '-',
      !tabOf(item) && {
        label: 'Rename File',
        disabled: locked ?? keptName(item),
        action: () => {
          renameFile(item);
        },
      },
      {
        label: 'Git',
        icon: 'branch',
        submenu: [
          ...gitOfFile(item),
          {
            label: item.ignored ? 'Remove from .gitignore' : 'Add to .gitignore',
            disabled: item.name === SETTINGS_FILE ? '.adp files are always committed' : null,
            action: () => {
              openedProject().git.setIgnored(ownerOf(item), fileOf(item), !item.ignored).catch(refused);
            },
          },
        ],
      },
      {
        label: 'Copy Path',
        action: () => {
          copy(onDisk(item));
        },
      },
      ...saveAsEntry(item),
    ];
  }
  const box = !!item.children;
  const pure = isBox(item);
  const why = lockedWhy(item);
  const mode = box ? modeOf(item) : null;
  const link = item.link;
  /* a row of the File System view: a level shown as its files, or what such a level holds (Peter, 2026-12-15) */
  const asFiles = (box && mode === 'files') || asFile(item);
  return [
    box && {
      label: 'New',
      icon: 'plus',
      disabled: why,
      /* in the File System view a level takes a plain file too, above the tools it takes */
      submenu:
        mode === 'files'
          ? [
              {
                label: 'File',
                icon: 'file',
                action: () => {
                  newFile(item);
                },
              },
              '-' as const,
              ...newEntries(item),
            ]
          : newEntries(item),
    },
    {
      label: 'Open',
      shortcut: KEYS.open,
      icon: pure ? 'canvas' : 'edit',
      action: () => {
        openDoc(item);
      },
    },
    ...rightSplitEntry(item),
    ...(asFiles ? openInOf(item) : []),
    ...adoptEntries(item),
    /* a level opens as the table of what it holds; what shows as no canvas itself is shown in the canvas of its
       level */
    {
      label: pure ? 'Open as Table' : 'Show in Canvas',
      icon: pure ? 'table' : 'canvas',
      action: () => {
        if (pure) {
          openDoc(item, 'table');
          return;
        }
        if (viewsOf(item).includes('canvas')) {
          openDoc(item, 'canvas');
          return;
        }
        openDoc(levelOf(item), 'canvas');
        pick(item);
      },
    },
    /* a Markdown document shows on the canvas of its level as its card or as a note whose text is its file */
    ...noteEntries(item),
    /* sharing it with others, an area or a group with what is under it, where the page offers it (spec 102) */
    ...collaborateEntry(item),
    /* what the tool of its kind offers of its own, and the tools that add ways to it, as Generate visualization of a
       causal loop diagram */
    ...(pagePortal().views.menuOf?.(item.kind)(item, toolHost) ?? []),
    /* the tools a person adds to this item, as .NET XUnit Tests to a folder, a solution or a project, and takes away */
    ...toolEntries(item, why),
    '-',
    {
      label: 'Rename',
      shortcut: KEYS.rename,
      disabled: why,
      action: () => {
        rename(item);
      },
    },
    /* the document itself is linked with items of other documents, where the page offers linking (ide-links): they
       take its id, and its name and theirs stay the same */
    item !== rootItem() && !link && linksPart()?.entry(item, '@', why),
    /* the name the item keeps is its .adp's; its file or folder is given another name here (Peter, 2026-12-15) */
    {
      label: 'Rename File',
      disabled:
        item === rootItem()
          ? 'The folder of the project is renamed outside Plicea'
          : link
            ? 'The folder of a link is where its repository is'
            : why,
      action: () => {
        renameFile(item);
      },
    },
    {
      label: 'Move',
      shortcut: KEYS.move,
      disabled: item === rootItem() ? 'The project root stays' : why,
      action: () => void move(item),
    },
    /* another place in its own level, the order its .adp keeps */
    {
      label: 'Move Up',
      shortcut: KEYS.moveUp,
      disabled: stepRefused(item, -1),
      action: () => void moveBy(item, -1),
    },
    {
      label: 'Move Down',
      shortcut: KEYS.moveDown,
      disabled: stepRefused(item, 1),
      action: () => void moveBy(item, 1),
    },
    {
      label: 'Change Icon',
      disabled: why,
      action: () => {
        const rect = $maybe(`.row[data-id="${item.id}"]`)?.getBoundingClientRect();
        iconPick(item, rect ? rect.left + 40 : 200, rect ? rect.bottom : 200);
      },
    },
    /* what a person may add to a level, where it is the project's own to change (etalii.adp spec 110) */
    box && {
      label: 'Accepted Tools',
      disabled: why ?? (linkOf(item) ? `Read-only, from ${item.name}` : unwritable(item)),
      action: () => {
        const rect = $maybe(`.row[data-id="${item.id}"]`)?.getBoundingClientRect();
        acceptsPick(item, rect ? rect.left + 40 : 200, rect ? rect.bottom : 200);
      },
    },
    {
      label: 'Delete',
      shortcut: KEYS.remove,
      disabled: item === rootItem() ? 'The project root stays' : why,
      action: () => void remove(item),
    },
    '-',
    box && {
      label: 'View As',
      icon: 'eye',
      submenu: [
        { label: 'Logical Structure', checked: mode === 'logical', action: () => void setMode(item, 'logical') },
        { label: 'File System', checked: mode === 'files', action: () => void setMode(item, 'files') },
        '-',
        {
          label: 'Show All Files',
          checked: mode === 'files' && showAll(item),
          disabled: mode !== 'files' ? 'File System view only' : null,
          action: () => {
            openedProject().levels.setShowAll(item, !showAll(item)).catch(refused);
          },
        },
      ],
    },
    link && {
      label: 'Switch Branch or Tag',
      icon: 'branch',
      submenu: refsOf(item).map(ref => ({
        label: ref || AS_CHECKED_OUT,
        checked: ref === link.ref,
        action: () => {
          void act(openedProject().solution.setRef(item, ref));
        },
      })),
    },
    link && {
      label: 'Update from Remote',
      icon: 'fetch',
      action: () => void act(openedProject().solution.updateLink(item)),
    },
    link && { label: 'Unlink Repository', action: () => void remove(item) },
    pure &&
      !link && {
        label: 'Link Repository',
        icon: 'link',
        disabled: why,
        action: () => {
          linkRepo(item);
        },
      },
    '-',
    {
      label: 'Git',
      icon: 'branch',
      submenu: [
        {
          /* no key of its own: Ctrl+K is the IDE's Commit of the active changelist (Git menu), wherever the focus is */
          label: 'Commit',
          disabled: changed(item) || changedFiles(item).length ? null : 'No local changes',
          action: () =>
            gitPart()?.commit([...changedFiles(item), ...changedFiles(item, openedProject().git.unversioned)]),
        },
        ...gitOfFile(item),
        {
          label: 'Rollback',
          shortcut: KEYS.rollback,
          disabled: changedFiles(item).length ? null : 'No local changes',
          action: () => gitPart()?.rollback(changedFiles(item)),
        },
      ],
    },
    box && {
      label: `Find in ${item.name}`,
      shortcut: KEYS.find,
      icon: 'search',
      action: () => {
        show('explorer');
        const field = $<HTMLInputElement>('#ex-q');
        field.placeholder = 'Search in ' + item.name;
        field.focus();
      },
    },
    ...saveAsEntry(item),
    {
      label: 'Copy',
      submenu: [
        {
          label: 'Name',
          action: () => {
            copy(item.name);
          },
        },
        {
          label: 'Path on Disk',
          action: () => {
            copy(onDisk(item));
          },
        },
        {
          label: 'ID',
          action: () => {
            copy(item.id);
          },
        },
      ],
    },
    '-',
    {
      label: 'Properties',
      shortcut: KEYS.properties,
      icon: 'props',
      action: () => {
        pick(item);
        show('properties');
      },
    },
  ];
}
