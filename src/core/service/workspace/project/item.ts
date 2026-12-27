/* An element of a project, and the settings of its level, as the contract has them. */
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { ViewMode } from '../../../storage/gen/adp/storage/v1/levels_pb';
import { isFlow, isNote, isPlace, type KeptLink, type View } from '../../../platform/adp-file';
import { ATTRIBUTES_FILE, IGNORE_FILE } from '../../../disk/root-files';
import { diskOf, keptNames, wrapsFolder } from '../../../storage/rules/names-and-paths';
import { type Held, type ItemInit, type LevelInit, type Node, leadsToOwn, toolsAdded } from '../nodes';
import { SHORT, VIEW } from './looked';

/* what is known of an element beside what its own file and its level say */
interface Known {
  /* its kind, where a tool here knows it, and the name of the one it shows as: a kind no tool here knows shows as a
     file or as a group, and is an error of the element */
  kind: Kind | undefined;
  shown: string;
  /* the name the files it is kept as go by */
  called: string;
  /* the link it is, where it is one */
  link: KeptLink | undefined;
  /* the name of a kind by its type */
  nameOf: (type: string) => string | undefined;
}

/* a kind kept as the files of a folder holds what is under it, and one that wraps its folder (a .NET project) holds it
   also while it is empty */
const contains = (held: Held | undefined, stored: readonly string[]): boolean =>
  !!held && (!stored.length || wrapsFolder(stored) || held.children.length > 0);
/* the files beside the elements of its level, without the ones it is kept as itself */
function filesOf(held: Held | undefined, kept: readonly string[]): string[] {
  const own = new Set([...kept, IGNORE_FILE, ATTRIBUTES_FILE]);
  return (held?.files ?? []).filter(name => !own.has(name));
}
/* its name on disk, where that is another than its name gives */
function fileOf({ found, parent }: Node, kind: Kind | undefined): string {
  const element = {
    name: found.name,
    folder: found.folder && !!found.own,
    kept: { suffix: kind?.storedSuffix ?? '', files: kind?.storedFiles ?? [], inside: false },
  };
  return !parent || found.disk === diskOf(element) ? '' : found.disk;
}
function linkOf(node: Node, link: KeptLink): NonNullable<ItemInit['link']> {
  const followed = node.linked?.followed;
  return {
    repository: link.repository,
    ref: link.ref ?? '',
    root: link.root ?? '',
    refs: followed?.refs ?? node.linked?.refs ?? [],
    resolved: followed?.commit.slice(0, SHORT) ?? '',
    editable: leadsToOwn(node),
    called: node.linked?.called ?? '',
  };
}

/* A link shows as the element it leads to: of its kind, taking what it takes. Its id and its name are its own, and its
   icon and the colour of that where one was chosen for it. */
function shownBy({ found, linked }: Node): { icon: string; colour: string; accepts: readonly string[] } {
  const led = linked?.settings;
  return {
    icon: found.icon ?? led?.icon ?? '',
    colour: found.colour ?? led?.colour ?? '',
    accepts: (led ?? found.own)?.accepts ?? [],
  };
}

/** An element as the contract has an item, with the ids of its children; held is its level, where it has one. */
export function itemOf(node: Node, held: Held | undefined, known: Known): ItemInit {
  const { found } = node;
  const { icon, colour, accepts } = shownBy(node);
  const children = held?.children ?? [];
  const stored = known.kind?.storedFiles ?? [];
  const item: ItemInit = {
    id: node.id,
    name: found.name,
    kind: known.shown,
    parentId: node.parent?.id ?? '',
    container: contains(held, stored),
    children: children.map(child => child.id),
    childCount: children.length,
    icon,
    colour,
    /* the keys its kind lets its entry carry, as the version of NVG a NATO Vector Graphics file is read as */
    ...(found.keys ? { entryKeys: { ...found.keys } } : {}),
    tools: toolsAdded(node),
    accepts: accepts.flatMap(type => known.nameOf(type) ?? []),
    file: fileOf(node, known.kind),
    files: filesOf(held, keptNames(stored, known.called)),
    flows: (held?.settings.canvas ?? []).filter(isFlow).map(flow => ({ fromId: flow.from, toId: flow.to })),
    path: node.path,
    entered: found.entered,
  };
  if (known.link) {
    item.link = linkOf(node, known.link);
  }
  if (node.via) {
    item.fromLink = node.via.id;
  }
  return item;
}

/* how a level is shown: what a person set for themselves goes before what the project says */
const viewOf = ({ settings, user }: Held): { view: View | undefined; showAll: boolean | undefined } => ({
  view: user?.view ?? settings.view,
  showAll: user?.showAllFiles ?? settings.showAllFiles,
});

/** The settings of an element's level as its files hold them; nothing where it has none, or holds no level. */
export function levelOf({ id, held }: Node): LevelInit | undefined {
  if (!held) {
    return undefined;
  }
  const { settings, user } = held;
  const { view, showAll } = viewOf(held);
  const own = user?.canvas ?? [];
  const layout = settings.canvas.filter(isPlace);
  const notes = settings.canvas.filter(isNote);
  if (!view && showAll === undefined && !layout.length && !notes.length && !own.length) {
    return undefined;
  }
  return {
    itemId: id,
    view: view ? VIEW[view] : ViewMode.UNSPECIFIED,
    layout: layout.map(place => ({ itemId: place.place, x: place.x, y: place.y })),
    ownLayout: own.map(place => ({ itemId: place.place, x: place.x, y: place.y })),
    notes: notes.map(note => ({
      id: note.note,
      of: note.of ?? '',
      box: note.box,
      colour: note.colour,
      text: note.text,
      author: note.by,
      addedAt: note.at,
    })),
    ...(showAll !== undefined ? { showAll } : {}),
  };
}
