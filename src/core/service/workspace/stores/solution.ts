/* Solution, as the program answers it: the hierarchy of a project read from its folder a level at a time (FR-013 to
   FR-015). Read answers the root and its children, Expand the children of one item, and a connection is told what
   changes in the levels it holds open. A command that changes the hierarchy is worked out as the steps of one change
   to the files (hierarchy.ts), carried out as a whole or not at all, and kept for Undo (FR-017, FR-019, FR-022). */
import { ignored } from '../../../log';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../calls/core';
import { Solution, type ChildrenSchema } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { add, adopt, convert } from '../hierarchy/add';
import { link, setAccepts, setColor, setEntryKey, setTools, setIcon, setRef } from '../hierarchy';
import { move, remove, addFile, renameFile } from '../hierarchy/move';
import { rename } from '../hierarchy/rename';
import type { Worked } from '../hierarchy/sheets';
import type { DiskProject } from '../project';
import type { Node } from '../nodes';
import { carryOut, inTurn } from './history';
import { linkSteps } from './content/saving';
import { nodeOf } from './node-of';
import { sent, type Opened } from './opened';
import type { Workspace } from './shared';
import { leading, nth, present } from '../../../platform/present';

type ChildrenInit = MessageInitShape<typeof ChildrenSchema>;

/* the children of an element, as the answer of a call that sends a level */
async function childrenSent(disk: DiskProject, node: Node, call: Call): Promise<ChildrenInit> {
  const items = await disk.items(await disk.children(node));
  return { itemId: node.id, items: items.map(item => sent(disk.id, item, call.connection)) };
}
/* the levels from the root down to each of the elements, each level once and a level after the ones above it */
async function levelsTo(disk: DiskProject, nodes: readonly Node[], call: Call): Promise<ChildrenInit[]> {
  const levels = new Map<Node, ChildrenInit>();
  for (const node of nodes) {
    const above: Node[] = [];
    for (let level = node.parent; level; level = level.parent) {
      above.unshift(level);
    }
    for (const level of above) {
      if (!levels.has(level)) {
        levels.set(level, await childrenSent(disk, level, call));
      }
    }
  }
  return [...levels.values()];
}
/* the element at a place on disk, from the project's root folder; its levels are read on the way down */
async function nodeAt(disk: DiskProject, path: string): Promise<Node | undefined> {
  let node: Node | undefined = disk.root;
  const parts = path.split('/').filter(Boolean);
  for (let depth = 1; node && depth <= parts.length; depth++) {
    const to = parts.slice(0, depth).join('/');
    node = (await disk.children(node)).find(child => child.path === to);
  }
  return node;
}

/* Has the workspace's server answer the calls of Solution: the items of a project, made, moved, renamed and removed. */
export function serveSolution(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  /* the root and its children; the root's level is open for whoever read it */
  server.on(
    Solution.method.read,
    async (request, call) => {
      const { disk, revisions } = await opened(request, call);
      call.connection?.hold(disk.id, disk.root.id);
      const [root] = leading(await disk.items([disk.root]), 1);
      return {
        revision: revisions.solution,
        rootId: disk.root.id,
        items: [
          sent(disk.id, root, call.connection),
          ...present(
            (await childrenSent(disk, disk.root, call)).items,
            '(await childrenSent(disk, disk.root, call)).items',
          ),
        ],
        path: disk.folder,
        root: disk.where.root,
      };
    },
    true,
  );

  server.on(
    Solution.method.expand,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const node = await nodeOf(disk, request.itemId);
      const [item] = leading(await disk.items([node]), 1);
      if (!item.container) {
        throw new Refused('invalid', `${item.name} does not hold items.`);
      }
      call.connection?.hold(disk.id, node.id);
      return childrenSent(disk, node, call);
    },
    true,
  );

  server.on(
    Solution.method.collapse,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const node = disk.node(request.itemId);
      /* the root's level stays open, and a level that is gone is closed already */
      if (node?.parent) {
        const under = (one: Node): string[] => [one.id, ...(one.held?.children ?? []).flatMap(under)];
        call.connection?.let(disk.id, under(node));
      }
      return {};
    },
    true,
  );

  server.on(
    Solution.method.reveal,
    async (request, call) => {
      const { disk } = await opened(request, call);
      const named: Node[] = [];
      if (request.path) {
        const node = await nodeAt(disk, request.path);
        if (node) {
          named.push(node);
        }
      } else {
        for (const id of request.itemIds) {
          const node = await nodeOf(disk, id).catch(ignored('workspace/stores/solution'));
          if (node) {
            named.push(node);
          }
        }
      }
      return { levels: await levelsTo(disk, named, call), itemId: request.path ? (named[0]?.id ?? '') : '' };
    },
    true,
  );

  /* a search spans the project: it waits until every level of it was read */
  server.on(
    Solution.method.find,
    async (request, call) => {
      const { disk } = await opened(request, call);
      await disk.levelsRead();
      const all = disk.all();
      const items = await disk.items(all);
      const found = all.filter((_, at) => {
        const item = nth(items, at);
        return (!request.kinds.length || request.kinds.includes(item.kind ?? '')) && (!request.links || !!item.link);
      });
      return { itemIds: found.map(node => node.id), levels: await levelsTo(disk, found, call) };
    },
    true,
  );

  /* A command on the hierarchy: worked out from the files as they are, carried out as a whole, and answered once
     every window was told what changed. Nothing is carried out where it changes nothing. */
  const change =
    <Request extends { projectId: string }, Answer>(
      work: (disk: DiskProject, request: Request) => Promise<Worked<Answer> | undefined>,
      unchanged: Answer,
    ) =>
    async (request: Request, call: Call): Promise<Answer> => {
      const project = await opened(request, call);
      return inTurn(project, async () => {
        await project.disk.changeable();
        const worked = await work(project.disk, request);
        if (!worked) {
          return unchanged;
        }
        if (worked.steps.length) {
          await carryOut(workspace, project, call, worked.label, worked.steps);
        }
        return worked.answer;
      });
    };
  /* a project whose elements are added, deleted and moved by calls of its own (the data folder: spec 101) */
  const own = <T>(disk: DiskProject, done: T): T => {
    if (disk.as.managed) {
      throw new Refused('not-here', 'That is done with the actions of the administration portal.');
    }
    return done;
  };
  server.on(
    Solution.method.add,
    change(
      async (disk, request) =>
        request.folder
          ? own(disk, convert)(disk, await nodeOf(disk, request.parentId), request.kind, request.folder)
          : request.file
            ? own(disk, adopt)(disk, await nodeOf(disk, request.parentId), request.kind, request.file)
            : own(disk, add)(disk, await nodeOf(disk, request.parentId), request.kind, request.empty),
      { itemId: '' },
    ),
  );
  server.on(Solution.method.rename, async (request, call) => {
    const project = await opened(request, call);
    return inTurn(project, async () => {
      await project.disk.changeable();
      const node = await nodeOf(project.disk, request.itemId);
      const worked = await rename(project.disk, node, request.name, request.first);
      if (!worked) {
        return {};
      }
      /* the items linked with it take its new name in the same command (ide-links) */
      const named = workspace.names ? await workspace.names(project, node.id, request.name.trim()) : [];
      const steps = [
        ...worked.steps,
        ...(await linkSteps(
          project,
          named,
          worked.steps.flatMap(step => (step.do === 'write' ? [step.path] : [])),
        )),
      ];
      if (steps.length) {
        await carryOut(workspace, project, call, worked.label, steps);
      }
      return worked.answer;
    });
  });
  server.on(
    Solution.method.renameFile,
    change(
      async (disk, request) =>
        own(disk, renameFile)(disk, await nodeOf(disk, request.itemId), request.name, request.path),
      { message: '' },
    ),
  );
  server.on(
    Solution.method.addFile,
    change(
      async (disk, request) =>
        own(disk, addFile)(disk, await nodeOf(disk, request.ownerId), request.name, request.folder),
      { message: '' },
    ),
  );
  server.on(
    Solution.method.delete,
    change(async (disk, request) => own(disk, remove)(disk, await nodeOf(disk, request.itemId)), { message: '' }),
  );
  server.on(
    Solution.method.move,
    change(
      async (disk, request) =>
        own(disk, move)(
          disk,
          await nodeOf(disk, request.itemId),
          await nodeOf(disk, request.parentId),
          request.beforeId,
        ),
      { message: '' },
    ),
  );
  server.on(
    Solution.method.setIcon,
    change(async (disk, request) => setIcon(disk, await nodeOf(disk, request.itemId), request.icon), { message: '' }),
  );
  server.on(
    Solution.method.setColor,
    change(async (disk, request) => setColor(disk, await nodeOf(disk, request.itemId), request.color), {
      message: '',
    }),
  );
  server.on(
    Solution.method.setEntryKey,
    change(async (disk, request) => setEntryKey(disk, await nodeOf(disk, request.itemId), request.key, request.value), {
      message: '',
    }),
  );
  server.on(
    Solution.method.setTools,
    change(async (disk, request) => setTools(disk, await nodeOf(disk, request.itemId), request.tools), {
      message: '',
    }),
  );
  server.on(
    Solution.method.setAccepts,
    change(async (disk, request) => setAccepts(disk, await nodeOf(disk, request.itemId), request.accepts), {
      message: '',
    }),
  );
  server.on(
    Solution.method.link,
    change(async (disk, request) => own(disk, link)(disk, await nodeOf(disk, request.parentId), request), {
      itemId: '',
      message: '',
    }),
  );
  server.on(
    Solution.method.setRef,
    change(async (disk, request) => own(disk, setRef)(disk, await nodeOf(disk, request.itemId), request.ref), {
      message: '',
    }),
  );
  /* Updating a link changes no file of the project: its remote is asked, the work tree the program keeps of its
     branch is brought to where the branch stands now, and what is under the link is read again. */
  server.on(Solution.method.updateLink, async (request, call) => {
    const project = await opened(request, call);
    return inTurn(project, async () => {
      const { disk } = project;
      await disk.changeable();
      const node = await nodeOf(disk, request.itemId);
      const { before, after, ref, paths } = await disk.update(node);
      if (paths.length) {
        await workspace.opened.changed(disk.id, paths, call);
      }
      const { name } = node.found;
      if (!ref) {
        return { message: `${name} is read as it is checked out` };
      }
      return {
        message:
          before === after
            ? `${name} is up to date with ${ref}`
            : `${name} is updated to ${after.slice(0, 7)} of ${ref}`,
      };
    });
  });
}
