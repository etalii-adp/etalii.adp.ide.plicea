/* What the New Project wizard writes in a real workspace (FR-017, FR-023; research R19; project-format.md): the
   hierarchy its answers make (wizard-plan.ts), as the files of a project (src/core/service/making/given.ts), and the root
   has the .gitignore and .gitattributes a project needs for git. Nothing here writes a file. */
import { partOf, type Given } from '../making/given';
import { planOf, type Plan, type Planned } from '../making/wizard-plan';
import { writeProject } from '../../disk/project';
import { ATTRIBUTES_FILE, IGNORE_FILE, newAttributesFile, newIgnoreFile } from '../../disk/root-files';
import type { CatalogueSnapshot, ProjectWizard } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { newShortGuid } from '../../storage/ids';
import { stated } from '../../platform/fields';
import { nth, present } from '../../platform/present';

export { asFolder, keptAs, startedAs } from '../making/given';

export interface NewProject {
  plan: Plan;
  /* the text of every file of the project, by its path from the root folder */
  files: Map<string, string>;
}

/* what the builds of an element and of all it holds leave behind */
const ignoredIn = (planned: Planned): string[] => [...(planned.ignores ?? []), ...planned.children.flatMap(ignoredIn)];

/* the files of a project the wizard makes, of the kinds a real workspace has */
export function newProject(
  wizard: ProjectWizard,
  real: CatalogueSnapshot,
  name: string,
  request: {
    readonly sizeId: string;
    readonly optionIds: readonly string[];
    readonly recipeIds: readonly string[];
    readonly exampleId?: string;
    readonly empty?: boolean;
  },
): NewProject {
  const kinds = new Map(real.kinds.map(kind => [kind.name, kind]));
  const plan = planOf(wizard, kind => kinds.get(kind), name, request);
  const given = (planned: Planned): Given =>
    stated({
      id: newShortGuid(),
      name: planned.name,
      kind: planned.kind,
      icon: planned.icon,
      disk: planned.file,
      accepts: planned.accepts,
      document: planned.document,
      tools: planned.tools,
      children: planned.children.map(given),
    });
  const root = partOf(given(plan.root), '', kinds);
  /* what the builds of the code leave behind is ignored in the area of that code alone: an item elsewhere may well be
     called Build */
  const ignored = plan.root.children.flatMap((area, at) => {
    const disk = nth(present(root.folder, 'root.folder').parts, at).disk;
    return [...new Set(ignoredIn(area))].map(pattern => `/${disk}/**/${pattern}`);
  });
  present(root.folder, 'root.folder').beside.set(IGNORE_FILE, newIgnoreFile(ignored));
  present(root.folder, 'root.folder').beside.set(ATTRIBUTES_FILE, newAttributesFile());
  return { plan, files: writeProject(root) };
}
