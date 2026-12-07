/* An example as the storage in the page starts with it: read from its files under examples/ with the reader every
   program uses (src/service/disk/), and turned into the items and levels of the contract. A link into the repository
   the examples are in is followed here, to the example its root folder is. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { folderFormOf } from '../../disk/folder';
import { isPlainFile } from '../../disk/level';
import { readProject, type Files, type Folder, type Part } from '../../disk/project';
import { ATTRIBUTES_FILE, IGNORE_FILE } from '../../disk/root-files';
import { isFlow, isNote, isPlace, type Settings } from '../../disk/settings';
import type { CatalogueSnapshot, Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { ViewMode, type LevelSchema } from '../../../storage/gen/adp/storage/v1/levels_pb';
import type { ItemSchema } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { gitHashOf } from '../../../storage/ids';
import { diskOf } from '../../../storage/rules';
import { catalogue } from '../common/catalogue';
import { heldIn } from './kept';
import { insideFormOf } from '../../../tools/service/insides';
import { at } from './start';

type ItemInit = MessageInitShape<typeof ItemSchema>;
type LevelInit = MessageInitShape<typeof LevelSchema>;

/* what the showcase is told beside the files of an example */
export interface Around {
  /* the folder of the examples in the repository they are in, which a link into that repository names its root from */
  inRepository: string;
  /* the day the moments in the files are of: a note that was added the day before shows as added yesterday, whenever
     the showcase is opened */
  asOf: string;
  /* the branches and tags a link into the project's own repository can follow */
  refs: string[];
  /* what is on a computer beside an item and git ignores, by the name of the item */
  ignored: Partial<Record<string, string[]>>;
  /* the documents of the examples that are the files of a folder (a web page: its .adp, its page.html and its
     page.css), as their tool is handed them, by the id of the item: what reads them may read HTML, which is read where
     the examples are read, and not here */
  pages: Partial<Record<string, unknown>>;
}

export interface Started {
  /* the folder the example is in, and where that is in its repository */
  path: string;
  root: string;
  items: ItemInit[];
  levels: LevelInit[];
  /* the name each item started with, and the first item that started with a name */
  names: Map<string, string>;
  byName: Map<string, string>;
  /* the file of an item's document, and the files beside the items of a folder, by the id of the item */
  documents: Map<string, string>;
  files: Map<string, Map<string, string>>;
  /* how a level shows for everybody, as its .adp says it */
  views: Map<string, ViewMode>;
  /* what the .adp of a folder holds, by the id of its item */
  settings: Map<string, Settings>;
}

/* a catalogue as an example is read with it: its kinds, each by its type without a version, and what a level takes
   that says nothing */
interface Read {
  kinds: readonly Kind[];
  byType: Map<string, Kind>;
  taken: string[];
}
const typeOf = (type: string): string => type.replace(/@.*$/, '');
const kindIn = (of: Read, type: string, where: string): Kind => {
  const kind = of.byType.get(typeOf(type));
  if (!kind) throw new Error(`${where}: no kind is called ${type}`);
  return kind;
};
export function readWith(given: CatalogueSnapshot): Read {
  const of: Read = {
    kinds: given.kinds,
    byType: new Map(given.kinds.map(kind => [typeOf(kind.type), kind])),
    taken: [],
  };
  const byName = (name: string): string => given.kinds.find(kind => kind.name === name)?.type ?? name;
  of.taken = given.defaultAccepts.map(name => typeOf(kindIn(of, byName(name), 'the catalogue').type));
  return of;
}
/* the catalogue of the user portal, which every example but the data folder is read with */
const USER_PORTAL = readWith(catalogue());
const viewOf = (settings: Settings): ViewMode =>
  settings.view === 'files' ? ViewMode.FILES : settings.view === 'logical' ? ViewMode.LOGICAL : ViewMode.UNSPECIFIED;

/* the files of one folder of the examples, by their path from that folder */
const under = (all: Record<string, string>, folder: string): Files =>
  new Map(
    Object.entries(all)
      .filter(([path]) => path.startsWith(folder + '/'))
      .map(([path, text]) => [path.slice(folder.length + 1), text]),
  );
function read(all: Record<string, string>, folder: string, of: Read, what = `examples/${folder}`): Part {
  const project = readProject(folder ? under(all, folder) : new Map(Object.entries(all)), of.kinds, of.taken);
  if (project.errors.length || !project.root)
    throw new Error(`${what}: ${project.errors.map(error => error.message).join(' ') || 'no project'}`);
  return project.root;
}

/* a moment of a file as the showcase has it: as many days before today as it is before the day the files are of, at
   the same time of day */
function moment(kept: string, asOf: string): string {
  const then = new Date(kept);
  const days = Math.round(
    (Date.parse(asOf + 'T00:00:00Z') - Date.UTC(then.getUTCFullYear(), then.getUTCMonth(), then.getUTCDate())) / 864e5,
  );
  const now = new Date();
  now.setDate(now.getDate() - days);
  now.setHours(then.getUTCHours(), then.getUTCMinutes(), 0, 0);
  return now.toISOString();
}

/* With no folder, the files are those of the example itself, as the data folder's are. */
export function started(all: Record<string, string>, folder: string, around: Around, of: Read = USER_PORTAL): Started {
  const kindOf = (type: string, where: string): Kind => kindIn(of, type, where);
  const items: ItemInit[] = [];
  const levels: LevelInit[] = [];
  /* the items whose documents hold items of their own, with their kind and their file */
  const modelled: { item: ItemInit; kind: Kind; file: string }[] = [];
  const documents = new Map<string, string>();
  const files = new Map<string, Map<string, string>>();
  const views = new Map<string, ViewMode>();
  const kept = new Map<string, Settings>();

  const adopt = (part: Part, parentId: string, where: string): string => {
    const linked = part.folder?.settings.link;
    /* A link shows as the element the project in its root folder is: its kind, what it takes, what it holds and its
       canvas. Its id and its name are its own, and its icon where it has one. */
    let shown = part;
    if (linked) {
      const root = linked.root ?? '';
      if (linked.repository !== '.' || !root.startsWith(around.inRepository + '/'))
        throw new Error(`${where}: a link of an example leads into ${around.inRepository} of its own repository`);
      shown = read(all, root.slice(around.inRepository.length + 1), of);
    }
    const kind = kindOf(shown.kind, where);
    const held: Folder | undefined = shown.folder;
    const element = {
      name: part.name,
      folder: !!held,
      kept: { suffix: kind.storedSuffix, files: kind.storedFiles, inside: kind.storedInside },
    };
    /* a file that is entered as a plain file is a file beside the elements: those show first, in the order they are
       entered, and the files nobody entered after them in the order of their names */
    const plain = (held?.parts ?? []).filter(isPlainFile);
    const beside = new Map([
      ...plain.map((file): [string, string] => [file.disk, file.text ?? '']),
      ...[...(held?.beside ?? [])].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ]);
    const item: ItemInit = {
      id: part.id,
      name: part.name,
      kind: kind.name,
      parentId,
      container: !!held && (!kind.storedFiles.length || held.parts.length > 0),
      icon: part.icon ?? shown.icon ?? '',
      colour: part.colour ?? shown.colour ?? '',
      accepts: (held?.settings.accepts ?? []).map(type => kindOf(type, where).name),
      file: !parentId || part.disk === diskOf(element) ? '' : part.disk,
      files: [...beside.keys()].filter(
        name => !kind.storedFiles.includes(name) && name !== IGNORE_FILE && name !== ATTRIBUTES_FILE,
      ),
      ignoredFiles: at(around.ignored, part.name) ?? [],
    };
    if (linked)
      item.link = {
        repository: linked.repository,
        ref: linked.ref ?? '',
        refs: around.refs,
        resolved: gitHashOf((linked.ref ?? '') + part.name),
        root: linked.root ?? '',
      };
    items.push(item);
    if (!held) {
      documents.set(part.id, part.text ?? '');
      return part.id;
    }
    files.set(part.id, beside);
    kept.set(part.id, held.settings);
    if (folderFormOf(kind.type)) {
      /* a document that is the files of a folder is what its tool is handed of them */
      const page = at(around.pages, part.id);
      if (!page) throw new Error(`${where}: a ${kind.label || kind.name} whose files were not read`);
      documents.set(part.id, JSON.stringify(page));
    } else if (kind.storedFiles.length) documents.set(part.id, beside.get(kind.storedFiles[0]) ?? '');
    item.children = held.parts
      .filter(child => !isPlainFile(child))
      .map(child => adopt(child, part.id, where + '/' + child.disk));
    const { settings } = held;
    item.flows = settings.canvas.filter(isFlow).map(flow => ({ fromId: flow.from, toId: flow.to }));
    const view = viewOf(settings);
    const layout = settings.canvas.filter(isPlace);
    const notes = settings.canvas.filter(isNote);
    if (view) views.set(part.id, view);
    if (view || layout.length || notes.length)
      levels.push({
        itemId: part.id,
        view,
        layout: layout.map(place => ({ itemId: place.place, x: place.x, y: place.y })),
        notes: notes.map(note => ({
          id: note.note,
          box: note.box,
          colour: note.colour,
          text: note.text,
          author: note.by,
          addedAt: moment(note.at, around.asOf),
        })),
      });
    if (insideFormOf(kind.type)) modelled.push({ item, kind, file: documents.get(part.id) ?? '' });
    return part.id;
  };
  const root = folder ? read(all, folder, of) : read(all, folder, of, around.inRepository);
  adopt(root, '', folder || around.inRepository);
  /* a document that holds items of its own (an ontology model its entity types) carries them as child items, so the
     hierarchy and its tool show the same things */
  for (const { item: model, kind, file } of modelled) {
    const holds = insideFormOf(kind.type)!.holds;
    const made = heldIn(kind, file).map((entity): ItemInit => ({
      id: entity.id,
      name: entity.name,
      kind: holds,
      parentId: model.id,
      icon: entity.external ? 'link' : '',
    }));
    model.container = true;
    model.children = made.map(item => item.id!);
    items.push(...made);
  }
  const names = new Map(items.map(item => [item.id!, item.name!]));
  const byName = new Map<string, string>();
  for (const listed of items) if (!byName.has(listed.name!)) byName.set(listed.name!, listed.id!);
  return {
    path: folder,
    root: folder ? around.inRepository + '/' + folder : around.inRepository,
    items,
    levels,
    names,
    byName,
    documents,
    files,
    views,
    settings: kept,
  };
}
