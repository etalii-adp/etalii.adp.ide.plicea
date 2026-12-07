/* The calls of the Solution store: reading the hierarchy a level at a time, and adding, renaming, moving, deleting,
   giving an icon, and linking a repository in. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../../storage/backend';
import { DocumentSchema } from '../../../../storage/gen/adp/storage/v1/content_pb';
import { ChangeState } from '../../../../storage/gen/adp/storage/v1/git_pb';
import { ItemSchema, Solution, type Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import type { EntityContent, OntologyDocument } from '../../../../storage/documents';
import { gitHashOf, newShortGuid } from '../../../../storage/ids';
import { ICON_COLOURS } from '../../../../storage/rules';
import type { ProjectState, World } from './core';
import { childrenSent, collapse, levelsTo, sent, tellSolution } from './open-levels';
import {
  childrenOf,
  inSentence,
  itemOf,
  keptAsAdp,
  kindOf,
  levelOf,
  linkOf,
  mark,
  parentOf,
  pathOf,
  startText,
  step,
  subtree,
  tellContent,
  tellGit,
  tellLevels,
  tellStatus,
  unmark,
  writable,
} from './project';
import { keptStarterOf } from './starters';

/* why a name cannot be given to an item; nothing is thrown when it can */
function nameable(state: ProjectState, item: Item, name: string): void {
  const parent = parentOf(state, item);
  if (!name) throw new Refused('invalid', 'A name is required.');
  if (/[\\/:*?"<>|]/.test(name)) throw new Refused('invalid', 'A name cannot contain \\ / : * ? " < > |');
  if (
    parent &&
    childrenOf(state, parent).some(sibling => sibling !== item && sibling.name.toLowerCase() === name.toLowerCase())
  )
    throw new Refused('taken', `"${name}" already exists in ${parent.name}.`);
}

/* the document of a model, as it is kept or as it starts */
export const ontologyOf = (world: World, state: ProjectState, model: Item): OntologyDocument =>
  JSON.parse(state.documents.get(model.id)?.text ?? startText(world, state, model)) as OntologyDocument;
/* keeps a document, as a write does, and gives it back to be told about */
export function keepDocument(state: ProjectState, itemId: string, text: string) {
  const was = state.documents.get(itemId);
  const doc = create(DocumentSchema, { itemId, revision: (was?.revision ?? 0) + 1, text });
  state.documents.set(itemId, doc);
  state.kept.documents = [...state.documents.values()];
  return doc;
}

function put(state: ProjectState, item: Item, parent: Item): void {
  state.items.set(item.id, item);
  state.kept.solution!.items.push(item);
  parent.children.push(item.id);
}

export function serveSolution(world: World): void {
  /* the root and its children; the root's level is open for whoever read it */
  world.on(Solution.method.read, (state, _request, call) => {
    const kept = state.kept.solution!;
    const root = itemOf(state, kept.rootId);
    call.connection?.hold(state.id, root.id);
    return {
      revision: kept.revision,
      rootId: kept.rootId,
      items: [sent(world, state, root, call.connection), ...childrenSent(world, state, root, call.connection).items!],
      path: kept.path,
      suggestedLink: kept.suggestedLink,
      suggestedLinkName: kept.suggestedLinkName,
      suggestedLinkParentId: kept.suggestedLinkParentId,
      root: kept.root,
    };
  });

  world.on(Solution.method.expand, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    if (!item.container) throw new Refused('invalid', `${item.name} does not hold items.`);
    call.connection?.hold(state.id, item.id);
    return childrenSent(world, state, item, call.connection);
  });

  world.on(Solution.method.collapse, (state, request, call) => {
    const item = state.items.get(request.itemId);
    /* the root's level stays open, and a level that is gone is closed already */
    if (item?.parentId) collapse(state, call.connection, item);
    return {};
  });

  world.on(Solution.method.reveal, (state, request, call) => {
    const named = request.path
      ? [...state.items.values()].filter(item => sent(world, state, item, undefined).path === request.path).slice(0, 1)
      : request.itemIds.flatMap(id => state.items.get(id) ?? []);
    return {
      levels: levelsTo(world, state, named, call.connection),
      itemId: request.path ? (named[0]?.id ?? '') : '',
    };
  });

  world.on(Solution.method.find, (state, request, call) => {
    const found = state.kept
      .solution!.items.filter(item => !request.kinds.length || request.kinds.includes(item.kind))
      .filter(item => !request.links || !!item.link);
    return { itemIds: found.map(item => item.id), levels: levelsTo(world, state, found, call.connection) };
  });

  world.on(Solution.method.add, (state, request, call) => {
    const parent = itemOf(state, request.parentId);
    const kind = world.kinds.get(request.kind);
    if (!kind) throw new Refused('unknown-kind', `There is no kind of item called ${request.kind}.`);
    if (!parent.container) throw new Refused('invalid', `${parent.name} does not hold items.`);
    writable(state, parent);
    const siblings = childrenOf(state, parent);
    const base = 'New ' + inSentence(kind);
    let name = base;
    let i = 2;
    while (siblings.some(sibling => sibling.name === name)) name = base + ' ' + i++;
    const item = create(ItemSchema, { id: newShortGuid(), name, kind: kind.name, parentId: parent.id, fresh: true });
    if (kind.name === 'group') {
      item.container = true;
      item.accepts = [...parent.accepts];
    }
    if (kind.takes.length) {
      item.container = true;
      item.accepts = [...kind.takes];
    }
    return step(world, state, call, `Add ${name}`, () => {
      put(state, item, parent);
      mark(world, state, item, ChangeState.ADDED);
      tellSolution(world, state, call, [item, parent]);
      /* it starts with what its tool starts a new item with, and an entity type gets a place in its model's document,
         under the others */
      const starter = keptStarterOf(kind.name, item.name);
      if (starter !== undefined) tellContent(world, state, call, [keepDocument(state, item.id, starter)]);
      if (kind.storedInside && kindOf(world, parent).tool === 'onto') {
        const doc = ontologyOf(world, state, parent);
        const placed = siblings.filter(sibling => doc.entities[sibling.id]?.x !== undefined);
        const height = (entity: EntityContent) => 38 + entity.attrs.length * 19;
        doc.entities[item.id] = {
          attrs: [],
          x: (placed.filter(other => other.fresh).length % 4) * 250,
          y:
            Math.max(
              0,
              ...placed
                .filter(other => !other.fresh)
                .map(other => (doc.entities[other.id].y ?? 0) + height(doc.entities[other.id])),
            ) + 40,
        };
        tellContent(world, state, call, [keepDocument(state, parent.id, JSON.stringify(doc))]);
      }
      tellGit(world, state, call);
      return { itemId: item.id };
    });
  });

  world.on(Solution.method.rename, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    const name = request.name.trim();
    writable(state, item);
    nameable(state, item, name);
    if (name === item.name) return {};
    return step(world, state, call, `Rename ${item.name} to ${name}`, () => {
      const added = state.kept.git!.items.find(tracked => tracked.itemId === item.id)?.state === ChangeState.ADDED;
      /* a new document that is still what its kind starts one with starts with its new name (hierarchy.ts, restarted) */
      const kindName = kindOf(world, item).name;
      const before = keptStarterOf(kindName, item.name);
      const restarted =
        before !== undefined && state.documents.get(item.id)?.text === before
          ? keptStarterOf(kindName, name)
          : undefined;
      item.name = name;
      if (item.link) item.link.resolved = gitHashOf(item.link.ref + item.name);
      mark(world, state, item, added ? ChangeState.ADDED : ChangeState.MODIFIED);
      tellSolution(world, state, call, [item]);
      tellGit(world, state, call);
      if (restarted !== undefined) keepDocument(state, item.id, restarted);
      tellContent(world, state, call);
      return {};
    });
  });

  world.on(Solution.method.delete, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    const parent = parentOf(state, item);
    if (!parent) throw new Refused('invalid', 'The project root stays');
    writable(state, item);
    const message = `Deleted ${item.name}${item.container ? ' and its ' + item.children.length + ' items' : ''}`;
    return step(world, state, call, `Delete ${item.name}`, () => {
      const gone = subtree(state, item);
      const ids = new Set(gone.map(one => one.id));
      parent.children = parent.children.filter(id => id !== item.id);
      parent.flows = parent.flows.filter(flow => flow.fromId !== item.id && flow.toId !== item.id);
      for (const id of ids) state.items.delete(id);
      state.kept.solution!.items = state.kept.solution!.items.filter(item => !ids.has(item.id));
      unmark(state, gone, true);
      const status = state.kept.status!;
      const problems = status.problems.filter(problem => !ids.has(problem.itemId));
      tellSolution(world, state, call, [parent], gone);
      /* an entity type leaves its model's document as well, with the relations it was in */
      if (kindOf(world, item).storedInside && kindOf(world, parent).tool === 'onto') {
        const doc = ontologyOf(world, state, parent);
        delete doc.entities[item.id];
        doc.relations = doc.relations.filter(([from, to]) => from !== item.id && to !== item.id);
        tellContent(world, state, call, [keepDocument(state, parent.id, JSON.stringify(doc))]);
      } else tellContent(world, state, call);
      tellGit(world, state, call);
      if (problems.length !== status.problems.length) {
        status.problems = problems;
        tellStatus(world, state, call);
      }
      return { message };
    });
  });

  world.on(Solution.method.move, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    const from = parentOf(state, item);
    const to = itemOf(state, request.parentId);
    if (!from) throw new Refused('invalid', 'The project root stays where it is.');
    if (!to.container) throw new Refused('invalid', `${to.name} does not hold items.`);
    writable(state, item);
    const link = linkOf(state, to);
    if (link) throw new Refused('read-only', `Read-only, from ${link.name} @ ${link.link!.ref}`);
    if (subtree(state, item).includes(to)) throw new Refused('invalid', `${item.name} cannot be moved into itself.`);
    const kind = kindOf(world, item);
    if (kind.storedInside && to !== from)
      throw new Refused('invalid', `${item.name} is kept inside ${from.name} and stays there.`);
    const accepts = to.accepts.length ? to.accepts : world.catalogue.defaultAccepts;
    if (to !== from && !accepts.includes(item.kind))
      throw new Refused('invalid', `${to.name} does not take ${inSentence(kind)}.`);
    if (to !== from) nameable(state, create(ItemSchema, { id: item.id, parentId: to.id }), item.name);
    const others = to.children.filter(id => id !== item.id);
    const before = others.indexOf(request.beforeId);
    const at = before < 0 ? others.length : before;
    if (to === from && to.children[at] === item.id) return {};
    return step(world, state, call, `Move ${item.name} to ${to.name}`, () => {
      if (to !== from) {
        /* it leaves the canvas of the level it was on: its place there, and the arrows it was at an end of */
        from.children = from.children.filter(id => id !== item.id);
        from.flows = from.flows.filter(flow => flow.fromId !== item.id && flow.toId !== item.id);
        const level = levelOf(state, from.id);
        if (level) {
          const places = level.layout.length + level.ownLayout.length;
          level.layout = level.layout.filter(place => place.itemId !== item.id);
          level.ownLayout = level.ownLayout.filter(place => place.itemId !== item.id);
          if (places !== level.layout.length + level.ownLayout.length) tellLevels(world, state, call);
        }
        item.parentId = to.id;
      }
      others.splice(at, 0, item.id);
      to.children = others;
      mark(world, state, item);
      tellSolution(world, state, call, to === from ? [to] : [item, from, to]);
      tellGit(world, state, call);
      tellContent(world, state, call);
      return { message: to === from ? '' : `Moved ${item.name} to ${to.name}` };
    });
  });

  world.on(Solution.method.setIcon, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    writable(state, item);
    return step(world, state, call, `Change the icon of ${item.name}`, () => {
      item.icon = request.icon;
      tellSolution(world, state, call, [item]);
      tellContent(world, state, call);
      /* a folder keeps its icon in its own .adp, a file that is an .adp of its own in itself, and any other file in
         the .adp of its level */
      return {
        message:
          'Icon saved in ' +
          (keptAsAdp(kindOf(world, item))
            ? pathOf(world, state, item)
            : pathOf(world, state, item.container ? item : parentOf(state, item)!) + '/.adp'),
      };
    });
  });

  world.on(Solution.method.setColour, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    writable(state, item);
    if (request.colour && !(ICON_COLOURS as readonly string[]).includes(request.colour))
      throw new Refused('invalid', `An icon cannot be ${request.colour}. It is one of ${ICON_COLOURS.join(', ')}.`);
    return step(world, state, call, `Change the colour of ${item.name}`, () => {
      item.colour = request.colour;
      tellSolution(world, state, call, [item]);
      tellContent(world, state, call);
      /* the colour of an icon is kept where the icon is */
      return {
        message:
          'Colour saved in ' +
          (keptAsAdp(kindOf(world, item))
            ? pathOf(world, state, item)
            : pathOf(world, state, item.container ? item : parentOf(state, item)!) + '/.adp'),
      };
    });
  });

  world.on(Solution.method.link, (state, request, call) => {
    const parent = itemOf(state, request.parentId);
    if (!parent.container || parent.link)
      throw new Refused('invalid', `A repository cannot be linked into ${parent.name}.`);
    writable(state, parent);
    const repo = world.seed.repository(request.repository);
    const name = request.name.trim() || 'Linked repository';
    nameable(state, create(ItemSchema, { parentId: parent.id }), name);
    return step(world, state, call, `Link ${name}`, () => {
      const item = create(ItemSchema, {
        id: newShortGuid(),
        name,
        kind: 'group',
        parentId: parent.id,
        container: true,
        icon: repo.icon,
        link: {
          repository: request.repository,
          ref: request.ref || repo.refs[0],
          refs: repo.refs,
          resolved: gitHashOf((request.ref || repo.refs[0]) + name),
          root: request.root,
        },
      });
      put(state, item, parent);
      const inside = repo.items.map(entry =>
        create(ItemSchema, { id: newShortGuid(), name: entry.name, kind: entry.kind, parentId: item.id }),
      );
      for (const child of inside) put(state, child, item);
      mark(world, state, item, ChangeState.ADDED);
      tellSolution(world, state, call, [item, ...inside, parent]);
      tellGit(world, state, call);
      tellContent(world, state, call);
      return { itemId: item.id, message: `${item.name} is linked. Its items continue the hierarchy here.` };
    });
  });

  world.on(Solution.method.setRef, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    if (!item.link) throw new Refused('invalid', `${item.name} is not a linked repository.`);
    if (!item.link.refs.includes(request.ref))
      throw new Refused('invalid', `${item.name} has no branch or tag called ${request.ref}.`);
    return step(world, state, call, `Let ${item.name} follow ${request.ref}`, () => {
      item.link!.ref = request.ref;
      item.link!.resolved = gitHashOf(request.ref + item.name);
      tellSolution(world, state, call, [item]);
      tellContent(world, state, call);
      return { message: `${item.name} now follows ${request.ref}` };
    });
  });

  world.on(Solution.method.updateLink, (state, request) => {
    const item = itemOf(state, request.itemId);
    if (!item.link) throw new Refused('invalid', `${item.name} is not a linked repository.`);
    return { message: `${item.name} is up to date with ${item.link.ref}` };
  });
}
