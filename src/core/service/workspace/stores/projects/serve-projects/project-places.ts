/* The folders and projects a person has, where they are kept, and what the page is told of them. */
import type { Account } from '../../../accounts';
import { basename, dirname, join } from 'node:path';
import { EXAMPLES, EXAMPLES_NAME, type Kept } from '../../projects';
import { readKept, writeKept } from '../../../system';
import { parse, stringify } from 'yaml';
import type { Held, Place } from './projects-shared';
import { isWithin, refOf } from '../../../files/where';
import { realpath } from '../../../../../files';
import { ignored } from '../../../../../log';
import { Refused } from '../../../../../storage/backend';
import type { Listed, Placed, Workspace } from '../../shared';
import { DEFAULT_WORKSPACE } from '../../../admin/data-folder';
import { BADGE_COLOURS, initialsOf } from '../../../../../storage/text';
import { nth, present } from '../../../../../platform/present';
import type { MessageInitShape } from '@bufbuild/protobuf';
import {
  type Project,
  type ProjectSchema,
  ProjectsSnapshotSchema,
  type Workspace as SentWorkspace,
  type WorkspaceSchema,
} from '../../../../../storage/gen/adp/storage/v1/projects_pb';
import type { Call, Server } from '../../../../calls/core';

/** What the rest of it takes of this. */
export interface ProjectPlacesParts {
  readonly placeOf: (account: Account) => Promise<Place | undefined>;
  readonly server: Server;
  readonly snapshot: (account: Account) => Promise<{
    revision: number;
    workspaces: Array<
      | SentWorkspace
      | {
          readonly $typeName?: never;
          id?: string;
          name?: string;
          folder?: string;
          repositories?: number;
          settings?: Record<string, string>;
        }
    >;
    projects: Array<
      | Project
      | {
          readonly $typeName?: never;
          id?: string;
          name?: string;
          initials?: string;
          colour?: string;
          path?: string;
          branch?: string;
          about?: string;
          opened?: string;
          asset?: boolean;
          errors?: number;
          repository?: string;
          ref?: string;
          root?: string;
          workspaceId?: string;
        }
    >;
    lastOpenedId: string;
    folders: boolean;
    startedId: string;
  }>;
  readonly confined: (account: Account, path: string, what: string) => Promise<void>;
  readonly withStarted: (account: Account) => Promise<unknown>;
  readonly list: (account: Account, at: Placed, opens?: boolean) => Promise<Listed>;
  readonly tell: (account: Account, call: Call) => Promise<void>;
  readonly projectOf: (
    listed: Listed,
    place?: Place,
  ) => Promise<{
    workspaceId: string;
    id: string;
    name: string;
    initials: string;
    colour: string;
    path: string;
    branch: string;
    repository: string;
    ref: string;
    root: string;
  }>;
  readonly listOf: (account: Account) => Promise<Kept>;
  readonly keep: (account: Account, kept: Kept) => Promise<void>;
  readonly holding: (place: Place | undefined, path: string) => Held | undefined;
  readonly NO_WORKSPACES: () => Refused;
  readonly workspaceIdOf: (listed: Pick<Listed, 'repository'>, place?: Place) => string;
}

/** The folders and projects a person has, where they are kept, and what the page is told of them. */
export function makeProjectPlaces(workspace: Workspace): ProjectPlacesParts {
  const { server } = workspace;
  let revision = 0;
  const file = (account: Account): string => join(workspace.folders.data, 'accounts', account.id, 'projects.yaml');
  /* the lists as they were last read or written, so that a call on a project does not read a file for it */
  const lists = new Map<string, Kept>();
  const listOf = async (account: Account): Promise<Kept> => {
    let list = lists.get(account.id);
    if (!list) {
      const kept = await readKept(file(account));
      const read = (kept ? parse(kept) : null) as Partial<Kept> | null;
      lists.set(account.id, (list = { projects: read?.projects ?? [], lastOpenedId: read?.lastOpenedId ?? '' }));
    }
    return list;
  };
  const keep = async (account: Account, kept: Kept): Promise<void> => {
    lists.set(account.id, kept);
    await writeKept(file(account), stringify(kept));
  };
  /* the project the program was started on is in the list as soon as anything asks for one of it */
  workspace.listed = async (account, projectId) => {
    if (projectId === workspace.started?.id) {
      await withStarted(account);
    }
    return (await listOf(account)).projects.find(project => project.id === projectId);
  };
  const placeOf = async (account: Account): Promise<Place | undefined> => {
    const place = await workspace.users?.placeOf(account);
    if (!place) {
      return undefined;
    }
    const workspaces = (await place.data.workspaces(place.user)).map(one => ({
      ...one,
      path: place.data.folderOf(place.user, one),
    }));
    return { ...place, workspaces };
  };
  /* the workspace a folder is in, where it is in one of them */
  const holding = (place: Place | undefined, path: string): Held | undefined =>
    place?.workspaces.find(one => isWithin(one.path, path));
  /* A path as the computer really names it, where links are followed: of the nearest folder of it that is there, for a
     folder that is still to be made. */
  const realOf = async (path: string): Promise<string> => {
    const real = await realpath(path).catch(ignored('workspace/stores/serve-projects'));
    if (real) {
      return real;
    }
    const parent = dirname(path);
    return parent === path ? path : join(await realOf(parent), basename(path));
  };
  /* With a data folder, what somebody enters, makes, clones into or clones from in the data folder is in one of their
     own workspaces, so that nobody reaches the repositories of another account by their folder (spec 101, FR-018). A
     folder outside the data folder is taken as before (spec 101, "Open" of any folder of the computer), and so is the
     project the program was started on, which is in everybody's list. */
  const confined = async (account: Account, path: string, what: string): Promise<void> => {
    const place = await placeOf(account);
    if (!place) {
      return;
    }
    const real = await realOf(path);
    if (!isWithin(await realOf(place.data.root), real)) {
      return;
    }
    const started = workspace.started?.repository;
    if (started && isWithin(await realOf(started), real)) {
      return;
    }
    for (const one of place.workspaces) {
      if (isWithin(await realOf(one.path), real)) {
        return;
      }
    }
    throw new Refused('outside', `${path} is in the data folder, and not in one of your workspaces. ${what}`.trim());
  };
  const NO_WORKSPACES = (): Refused =>
    new Refused('not-here', 'This program has no data folder, and so no workspaces.');
  /* The workspace a listed project is shown in: the one of the data folder that holds its repository; in the
     online version, Examples for the clone's, and the person's Default for one outside the data folder, as the projects
     made before workspaces were (etalii.adp spec 105, amendment 2, research R16) */
  const workspaceIdOf = (listed: Pick<Listed, 'repository'>, place?: Place): string => {
    const { examples } = workspace;
    if (examples && isWithin(examples.folder, listed.repository)) {
      return EXAMPLES;
    }
    const held = holding(place, listed.repository)?.id;
    if (held || !examples) {
      return held ?? '';
    }
    return (place?.workspaces.find(one => one.name === DEFAULT_WORKSPACE) ?? place?.workspaces[0])?.id ?? '';
  };
  const projectOf = async (listed: Listed, place?: Place) => ({
    workspaceId: workspaceIdOf(listed, place),
    id: listed.id,
    name: listed.name,
    initials: initialsOf(listed.name),
    colour: listed.colour,
    path: listed.root ? join(listed.repository, ...listed.root.split('/')) : listed.repository,
    branch: await refOf(listed.repository),
    repository: listed.repository,
    ref: await refOf(listed.repository),
    root: listed.root,
  });
  /* enters a project in an account's list, as the first of it and the one that was opened last */
  const list = async (account: Account, at: Placed, opens = true): Promise<Listed> => {
    const kept = await listOf(account);
    const listed: Listed = kept.projects.find(project => project.id === at.id) ?? {
      id: at.id,
      name: at.name,
      colour: nth(BADGE_COLOURS, kept.projects.length % BADGE_COLOURS.length),
      repository: at.repository,
      root: at.root,
    };
    listed.name = at.name;
    kept.projects = [listed, ...kept.projects.filter(project => project.id !== at.id)];
    if (opens || !kept.projects.some(project => project.id === kept.lastOpenedId)) {
      kept.lastOpenedId = at.id;
    }
    await keep(account, kept);
    return listed;
  };
  /* The other projects of the online version's Examples are in every account's list too, once, after the ones there,
     without becoming the one that was opened last (spec 105, FR-041) */
  const examplesFor = new Map<string, Promise<unknown>>();
  const withExamples = (account: Account): Promise<unknown> => {
    const also = workspace.examples?.also ?? [];
    if (!also.length) {
      return Promise.resolve();
    }
    let once = examplesFor.get(account.id);
    if (!once) {
      examplesFor.set(
        account.id,
        (once = (async () => {
          const kept = await listOf(account);
          let added = false;
          for (const at of also) {
            if (!kept.projects.some(project => project.id === at.id)) {
              kept.projects.push({
                id: at.id,
                name: at.name,
                colour: nth(BADGE_COLOURS, kept.projects.length % BADGE_COLOURS.length),
                repository: at.repository,
                root: at.root,
              });
              added = true;
            }
          }
          if (added) {
            await keep(account, kept);
          }
        })()),
      );
    }
    return once;
  };
  /* The project the program was started on is in the list of whoever signs in, first: entered once for an account in
     a run of the program, so that a list somebody arranged since, or took the project off, stays as it is. It is the
     project opened last only for an account that has none yet: the online version of Plicea starts a worker on Atlas
     at every visit, and a person signing in again finds the project they had open last. */
  const startedFor = new Map<string, Promise<unknown>>();
  const withStarted = (account: Account): Promise<unknown> => {
    const { started } = workspace;
    if (!started) {
      return Promise.resolve();
    }
    let once = startedFor.get(account.id);
    if (!once) {
      startedFor.set(account.id, (once = list(account, started, false)));
    }
    return once;
  };
  const snapshot = async (account: Account) => {
    await withStarted(account);
    await withExamples(account);
    const kept = await listOf(account);
    const started = workspace.started?.id ?? '';
    const place = await placeOf(account);
    const workspaces: Array<MessageInitShape<typeof WorkspaceSchema>> = [];
    if (workspace.examples) {
      workspaces.push({
        id: EXAMPLES,
        name: EXAMPLES_NAME,
        folder: workspace.examples.folder,
        repositories: 1,
      });
    }
    for (const one of place?.workspaces ?? []) {
      workspaces.push({
        id: one.id,
        name: one.name,
        folder: one.path,
        repositories: await present(place, 'place').data.repositoryCount(present(place, 'place').user, one),
      });
    }
    const projects: Array<MessageInitShape<typeof ProjectSchema>> = await Promise.all(
      kept.projects.map(listed => projectOf(listed, place)),
    );
    /* the projects that are listed and do not open, right after the one they are listed after (shared.ts) */
    const others = workspace.parts?.others;
    if (others) {
      const named = new Set(projects.map(project => project.name));
      const after = projects.findIndex(project => project.name === others.after) + 1;
      projects.splice(
        after,
        0,
        ...others.projects.filter(other => !named.has(other.name)).map(other => ({ ...other })),
      );
    }
    return {
      revision,
      workspaces,
      projects,
      lastOpenedId: kept.lastOpenedId,
      folders: true,
      startedId: kept.projects.some(project => project.id === started) ? started : '',
    };
  };
  /* tells every window of an account its list; no other account hears of it */
  const tell = async (account: Account, call: Call): Promise<void> => {
    revision++;
    const told = await snapshot(account);
    server.emit('Projects', '', revision, call, ProjectsSnapshotSchema, connection =>
      connection.account === account.id ? told : null,
    );
  };
  return {
    placeOf,
    server,
    snapshot,
    confined,
    withStarted,
    list,
    tell,
    projectOf,
    listOf,
    keep,
    holding,
    NO_WORKSPACES,
    workspaceIdOf,
  };
}
