/* Answers what a page asks of the projects: opening, making, cloning and removing one. */
import type { Workspace } from '../shared';
import { makeProjectPlaces } from './serve-projects/project-places';
import { serveProjectMaking } from './serve-projects/project-made';
import { serveProjectChanges } from './serve-projects/project-changes';

/* Has the workspace's server answer the calls of Projects: the projects of each account, made, cloned, renamed and
   removed. */
export function serveProjects(workspace: Workspace): void {
  const projectPlaces = makeProjectPlaces(workspace);
  const projectMade = serveProjectMaking(workspace, projectPlaces);
  serveProjectChanges(workspace, projectPlaces, projectMade);
}
