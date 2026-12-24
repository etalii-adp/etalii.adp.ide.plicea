/* What the New Project wizard writes in a real workspace (FR-017, FR-023; research R19; project-format.md): the
   hierarchy its answers make (wizard-plan.ts), as the files of a project (src/core/service/common/given.ts), and the root
   has the .gitignore and .gitattributes a project needs for git. Nothing here writes a file. */
import { partOf, type Given } from '../common/given';
import { planOf, type Plan, type Planned } from '../common/wizard-plan';
import { writeProject } from '../../disk/project';
import { ATTRIBUTES_FILE, IGNORE_FILE, newAttributesFile, newIgnoreFile } from '../../disk/root-files';
import type { CatalogueSnapshot, ProjectWizard } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { newShortGuid } from '../../storage/ids';
import { present } from '../../platform/present';

export { asFolder, keptAs, startedAs } from '../common/given';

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
  const given = (planned: Planned): Given => ({
    id: newShortGuid(),
    name: planned.name,
    kind: planned.kind,
    icon: planned.icon,
    disk: planned.file,
    accepts: planned.accepts,
    document: planned.document,
    children: planned.children.map(given),
  });
  const root = partOf(given(plan.root), '', kinds);
  present(root.folder, 'root.folder').beside.set(IGNORE_FILE, newIgnoreFile());
  present(root.folder, 'root.folder').beside.set(ATTRIBUTES_FILE, newAttributesFile());
  return { plan, files: writeProject(root) };
}
