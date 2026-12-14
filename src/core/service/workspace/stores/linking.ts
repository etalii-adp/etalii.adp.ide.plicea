/* Linking items of several documents, as the program answers it: the items of every document whose tool lets them be
   linked, read through the project's index of ids (../items.ts), and a link, which writes every document it changes as
   one command, so that one Undo takes it back and every window that shows one of them follows. */
import { Content } from '../../../storage/gen/adp/storage/v1/content_pb';
import type { Call } from '../../common/core';
import type { Node } from '../nodes';
import type { Step } from '../write';
import { saving } from './content';
import { carryOut, inTurn } from './history';
import type { Opened } from './opened';
import type { Workspace } from './shared';

/* the names of the levels above an element, from the project down; the project itself is not named */
const levelsAbove = (node: Node): string[] => {
  const names: string[] = [];
  for (let at = node.parent; at?.parent; at = at.parent) names.unshift(at.found.name);
  return names;
};

export function serveLinking(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  server.on(
    Content.method.readLinkables,
    async (request, call) => {
      const project = await opened(request, call);
      const documents = await project.items.linkables();
      return {
        documents: documents.map(({ node, items }) => ({
          itemId: node.id,
          name: node.found.name,
          kind: project.disk.kind(node)?.name ?? '',
          path: levelsAbove(node),
          items: items.map(item => ({
            key: item.key,
            id: item.id ?? '',
            name: item.name,
            path: [...item.path],
            what: item.what ?? '',
            uses: item.uses,
          })),
        })),
      };
    },
    true,
  );

  server.on(Content.method.link, async (request, call) => {
    const project = await opened(request, call);
    return inTurn(project, async () => {
      const { id, changes } = await project.items.link(
        request.items.map(one => ({ itemId: one.itemId, key: one.key })),
        request.name,
        request.target,
      );
      const steps: Step[] = [];
      for (const change of changes) {
        const { step } = await saving(project, change.path, change.version, change.text, true);
        if (step) steps.push(step);
      }
      const name = request.name.trim();
      if (steps.length) await carryOut(workspace, project, call, `Link ${name}`, steps);
      return {
        id,
        message: `Linked as "${name}".`,
      };
    });
  });
}
