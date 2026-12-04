/* What the New Project wizard writes in a real workspace (FR-017, FR-023; research R19; project-format.md): the
   hierarchy its answers make (wizard-plan.ts), as the files of a project. Every level is a folder with its .adp,
   every other element the file or the folder its kind is kept as, with what its tool starts a new one with, and the
   root has the .gitignore and .gitattributes a project needs for git. Nothing here writes a file. */
import { keptOf } from '../src/storage/backends/_example/kept';
import { catalogue } from '../src/storage/backends/common/catalogue';
import { planOf, type Plan, type Planned } from '../src/storage/backends/common/server/wizard-plan';
import { newDiskName } from '../src/storage/disk/names';
import { writeProject, type Folder, type Part } from '../src/storage/disk/project';
import { ATTRIBUTES_FILE, IGNORE_FILE, newAttributesFile, newIgnoreFile } from '../src/storage/disk/root-files';
import { SHARED_HEADER, type Settings } from '../src/storage/disk/settings';
import type { CatalogueSnapshot, Kind, ProjectWizard } from '../src/storage/gen/adp/storage/v1/catalogue_pb';
import { newShortGuid } from '../src/storage/ids';
import { SETTINGS_FILE } from '../src/storage/rules';

const typeOf = (kind: string): string => kind.replace(/@.*$/, '');

/* A kind with a tool and no files of its own is kept as one file; any other is a folder. */
export const asFolder = (kind: Pick<Kind, 'storedSuffix' | 'storedFiles' | 'tool'>): boolean =>
  !kind.storedSuffix && (!kind.tool || kind.storedFiles.length > 0);

/* the tool whose document a file of a kind keeps, as the tools have it; a real workspace shows that file as text */
let tools: Map<string, string> | undefined;
/* The file a document is kept as, by the kind it is of: text that ends in a line end, and what a tool reads as JSON
   over several lines, so that a change to it is a change of a few lines. */
export function keptAs(kindName: string, document: string): string {
  tools ??= new Map(catalogue().kinds.map(kind => [kind.name, kind.tool]));
  return keptOf(tools.get(kindName) ?? '', document, () => '');
}

export interface NewProject {
  plan: Plan;
  /* the text of every file of the project, by its path from the root folder */
  files: Map<string, string>;
}

/* the files of a project the wizard makes, of the kinds a real workspace has */
export function newProject(
  wizard: ProjectWizard,
  real: CatalogueSnapshot,
  name: string,
  request: { readonly sizeId: string; readonly optionIds: readonly string[]; readonly recipeIds: readonly string[] },
): NewProject {
  const kinds = new Map(real.kinds.map(kind => [kind.name, kind]));
  const plan = planOf(wizard, kind => kinds.get(kind), name, request);
  const partOf = (planned: Planned, disk: string): Part => {
    const kind = kinds.get(planned.kind)!;
    const part: Part = { id: newShortGuid(), name: planned.name, kind: kind.type, disk, entered: true };
    if (planned.icon) part.icon = planned.icon;
    const document = keptAs(kind.name, planned.document ?? '');
    if (!asFolder(kind)) {
      part.text = document;
      /* a kind that is kept as an .adp of its own says its id, name, kind and icon in that file */
      if (kind.storedSuffix === SETTINGS_FILE) part.adp = true;
      return part;
    }
    const settings: Settings = {
      header: [SHARED_HEADER],
      id: part.id,
      name: part.name,
      kind: kind.type,
      children: [],
      canvas: [],
    };
    const accepts = planned.accepts.flatMap(taken => kinds.get(taken)?.type ?? []).map(typeOf);
    if (accepts.length) settings.accepts = accepts;
    const folder: Folder = { settings, parts: [], beside: new Map() };
    /* the document of a kind that is kept as the files of a folder is the first of them */
    kind.storedFiles.forEach((file, at) => folder.beside.set(file, at ? '' : document));
    const taken = [...kind.storedFiles];
    for (const child of planned.children) {
      const of = kinds.get(child.kind)!;
      const named = child.file || newDiskName(child.name, asFolder(of) ? '' : of.storedSuffix, taken);
      taken.push(named);
      folder.parts.push(partOf(child, named));
    }
    part.folder = folder;
    return part;
  };
  const root = partOf(plan.root, '');
  root.folder!.beside.set(IGNORE_FILE, newIgnoreFile());
  root.folder!.beside.set(ATTRIBUTES_FILE, newAttributesFile());
  return { plan, files: writeProject(root) };
}
