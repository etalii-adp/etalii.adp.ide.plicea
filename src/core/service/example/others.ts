/* The other projects of the example workspace, which are listed and do not open: by the id the online version in the page
   gives them, in the workspace Examples with the project that opens (spec 105, amendment 2). */
import { shortGuidOf } from '../../storage/ids';
import { listed } from './gen/projects';

export const OTHERS: ReadonlyMap<string, OtherProjectsMade['projects'][number]> = new Map(
  listed.projects
    .filter(project => project.name !== listed.opens)
    .map(project => {
      const id = shortGuidOf('project/' + project.name);
      return [
        id,
        {
          ...project,
          id,
          workspaceId: 'examples',
          errors: 0,
          repository: '',
          ref: '',
          root: '',
          $typeName: 'adp.storage.v1.Project' as const,
        },
      ];
    }),
);

/* what otherProjects gives */
export interface OtherProjectsMade {
  after: string;
  closed: string;
  projects: Array<{
    id: string;
    workspaceId: string;
    errors: number;
    repository: string;
    ref: string;
    root: string;
    $typeName: 'adp.storage.v1.Project';
    name: string;
    initials: string;
    colour: string;
    path: string;
    branch: string;
    about: string;
    opened: string;
    asset: boolean;
  }>;
}

/** As a service on the examples lists them (src/core/service/workspace/stores/shared.ts, parts.others). */
export const otherProjects = (): OtherProjectsMade => ({
  after: listed.opens,
  closed: listed.closed,
  projects: [...OTHERS.values()],
});
