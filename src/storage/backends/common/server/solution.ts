/* The calls of the Solution store: reading the hierarchy, and adding, renaming, deleting, giving an icon, and linking a
   repository in. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../backend';
import { DocumentSchema } from '../../../gen/adp/storage/v1/content_pb';
import { ChangeState } from '../../../gen/adp/storage/v1/git_pb';
import { ItemSchema, Solution, type Item } from '../../../gen/adp/storage/v1/solution_pb';
import type { EntityContent, OntologyDocument } from '../../../documents';
import { gitHashOf, newShortGuid } from '../../../ids';
import type { ProjectState, World } from './core';
import {
  childrenOf,
  inSentence,
  itemOf,
  kindOf,
  mark,
  parentOf,
  pathOf,
  startText,
  step,
  subtree,
  tellContent,
  tellGit,
  tellSolution,
  tellStatus,
  unmark,
  writable,
} from './project';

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
  const { server } = world;

  server.on(Solution.method.read, ref => world.project(ref.projectId).kept.solution!);

  server.on(Solution.method.add, (request, call) => {
    const state = world.project(request.projectId);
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
      /* a model starts with an empty document, and an entity type gets a place in its model's document, under the
         others */
      if (kindOf(world, item).tool === 'onto')
        tellContent(world, state, call, [
          keepDocument(state, item.id, JSON.stringify({ entities: {}, relations: [] } satisfies OntologyDocument)),
        ]);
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

  server.on(Solution.method.rename, (request, call) => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    const name = request.name.trim();
    writable(state, item);
    nameable(state, item, name);
    if (name === item.name) return {};
    return step(world, state, call, `Rename ${item.name} to ${name}`, () => {
      const added = state.kept.git!.items.find(tracked => tracked.itemId === item.id)?.state === ChangeState.ADDED;
      item.name = name;
      if (item.link) item.link.resolved = gitHashOf(item.link.ref + item.name);
      mark(world, state, item, added ? ChangeState.ADDED : ChangeState.MODIFIED);
      tellSolution(world, state, call, [item]);
      tellGit(world, state, call);
      tellContent(world, state, call);
      return {};
    });
  });

  server.on(Solution.method.delete, (request, call) => {
    const state = world.project(request.projectId);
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
      tellSolution(world, state, call, [parent], [...ids]);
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

  server.on(Solution.method.setIcon, (request, call) => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    writable(state, item);
    return step(world, state, call, `Change the icon of ${item.name}`, () => {
      item.icon = request.icon;
      tellSolution(world, state, call, [item]);
      tellContent(world, state, call);
      return {
        message: 'Icon saved in ' + pathOf(world, state, item.container ? item : parentOf(state, item)!) + '/.adp',
      };
    });
  });

  server.on(Solution.method.link, (request, call) => {
    const state = world.project(request.projectId);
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

  server.on(Solution.method.setRef, (request, call) => {
    const state = world.project(request.projectId);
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

  server.on(Solution.method.updateLink, request => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    if (!item.link) throw new Refused('invalid', `${item.name} is not a linked repository.`);
    return { message: `${item.name} is up to date with ${item.link.ref}` };
  });
}
