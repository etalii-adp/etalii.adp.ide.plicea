/* Linking items of several documents, as the program answers it through the tool that links them (StoreHost.links):
   the items of every document whose tool lets them be linked, read through the project's index of ids (index.ts), a
   link, which writes every document it changes as one command, so that one Undo takes it back and every window that
   shows one of them follows; and, before any document is written, what other documents become with it. */
import { Content } from '../../../../../core/storage/gen/adp/storage/v1/content_pb';
import type { OpenedProject, StoreHost } from '../../../../../core/platform/service/store-host';
import { ItemIndex } from './item-index';
import { itemsCacheOf } from './items-cache-of';

/* Has the server answer the calls of the item index, one index for each open project. */
export function serve(host: StoreHost): void {
  const { server, links } = host;
  /* the index of each project that is open, made when it is first needed */
  const indexes = new WeakMap<OpenedProject, ItemIndex>();
  const indexOf = (project: OpenedProject): ItemIndex => {
    let index = indexes.get(project);
    if (!index) {
      indexes.set(project, (index = new ItemIndex(links, project, itemsCacheOf(project.disk.id))));
    }
    return index;
  };

  /* the element whose document is the file at a path: its own file, or the first file of a folder its kind is kept as */
  links.follow = async (project, path, text) => {
    const at = project.disk.at(path);
    const node =
      at && at.path === path && links.formOf(project, at)
        ? at
        : links.holders(project).find(one => links.documentOf(project, one) === path);
    return node ? indexOf(project).following(node, text) : [];
  };

  /* the items linked with an element take its new name, in the same command as the rename */
  links.named = (project, nodeId, name) => indexOf(project).renamed(nodeId, name);

  server.on(
    Content.method.readLinkables,
    async (request, call) => {
      const project = await host.opened.of(call, request.projectId);
      const documents = await indexOf(project).linkables();
      return {
        documents: documents.map(({ node, items }) => ({
          itemId: node.id,
          name: node.found.name,
          kind: links.kindOf(project, node),
          path: links.above(project, node),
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
    const project = await host.opened.of(call, request.projectId);
    return links.inTurn(project, async () => {
      const { id, changes } = await indexOf(project).link(
        request.items.map(one => ({ itemId: one.itemId, key: one.key })),
        request.name,
        request.target,
      );
      const name = request.name.trim();
      await links.write(project, call, `Link ${name}`, changes);
      return { id, message: `Linked as "${name}".` };
    });
  });

  server.on(Content.method.unlink, async (request, call) => {
    const project = await host.opened.of(call, request.projectId);
    return links.inTurn(project, async () => {
      const refs = request.items.map(one => ({ itemId: one.itemId, key: one.key }));
      const { id, changes } = await indexOf(project).unlink(refs);
      const what = refs.length === 1 ? 'The item was' : `${refs.length} items were`;
      await links.write(project, call, 'Unlink', changes);
      return { id, message: `${what} unlinked.` };
    });
  });
}
