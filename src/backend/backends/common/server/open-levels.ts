/* Which levels of a hierarchy a connection holds open, and what it is therefore sent of it. A connection is one page
   behind the wire, or the one page a storage in the page is in. It is sent the children of a level it expanded, and from
   then on what changes among them; of a level it does not hold open it is sent how many children there are. */
import { clone, type MessageInitShape } from '@bufbuild/protobuf';
import {
  ItemSchema,
  SolutionChangesSchema,
  type ChildrenSchema,
  type Item,
} from '../../../../storage/gen/adp/storage/v1/solution_pb';
import type { Call, ProjectState, World } from './core';
import { childrenOf, linkOf, parentOf, pathOf, subtree } from './project';

export class Connection {
  /* the ids of the levels that are open, by the id of their project */
  private readonly open = new Map<string, Set<string>>();
  /* who is signed in over it, by the id of the account, where a backend has accounts; nobody before a sign-in */
  account = '';

  holds(projectId: string, itemId: string): boolean {
    return this.open.get(projectId)?.has(itemId) ?? false;
  }
  hold(projectId: string, itemId: string): void {
    let levels = this.open.get(projectId);
    if (!levels) this.open.set(projectId, (levels = new Set()));
    levels.add(itemId);
  }
  /* lets go of levels; what is told of them from then on is how many children they have */
  let(projectId: string, itemIds: Iterable<string>): void {
    const levels = this.open.get(projectId);
    if (levels) for (const id of itemIds) levels.delete(id);
  }
  /* the levels of a project that are open */
  held(projectId: string): string[] {
    return [...(this.open.get(projectId) ?? [])];
  }
}

/* where an item is on disk, from the project's root folder */
function placeOf(world: World, state: ProjectState, item: Item): string {
  const root = state.kept.solution!.path;
  const path = pathOf(world, state, item);
  return path === root ? '' : path.startsWith(root + '/') ? path.slice(root.length + 1) : path;
}

/* an item as a connection is sent it: with the ids of its children where it holds the item's level open */
export function sent(world: World, state: ProjectState, item: Item, connection: Connection | undefined): Item {
  const made = clone(ItemSchema, item);
  made.childCount = item.children.length;
  if (!connection?.holds(state.id, item.id)) made.children = [];
  made.path = placeOf(world, state, item);
  made.entered = true;
  made.fromLink = linkOf(state, parentOf(state, item))?.id ?? '';
  return made;
}

/* the children of an item, as the answer of a call that sends a level */
export const childrenSent = (
  world: World,
  state: ProjectState,
  item: Item,
  connection: Connection | undefined,
): MessageInitShape<typeof ChildrenSchema> => ({
  itemId: item.id,
  items: childrenOf(state, item).map(child => sent(world, state, child, connection)),
});

/* the levels from the root down to each of the items, each level once and a level after the ones above it */
export function levelsTo(
  world: World,
  state: ProjectState,
  items: readonly Item[],
  connection: Connection | undefined,
): MessageInitShape<typeof ChildrenSchema>[] {
  const levels = new Map<string, MessageInitShape<typeof ChildrenSchema>>();
  for (const item of items) {
    const above: Item[] = [];
    for (let level = parentOf(state, item); level; level = parentOf(state, level)) above.unshift(level);
    for (const level of above)
      if (!levels.has(level.id)) levels.set(level.id, childrenSent(world, state, level, connection));
  }
  return [...levels.values()];
}

/* what a connection is told of a change: the items that are in a level it holds open, the root, and of the items that
   are gone the ones that were in such a level. A level that is gone is no longer held open. */
export function told(
  world: World,
  state: ProjectState,
  connection: Connection,
  upserted: readonly Item[],
  removed: readonly Item[],
): MessageInitShape<typeof SolutionChangesSchema> {
  connection.let(
    state.id,
    connection.held(state.id).filter(id => !state.items.has(id)),
  );
  return {
    upserted: upserted
      .filter(item => !item.parentId || connection.holds(state.id, item.parentId))
      .map(item => sent(world, state, item, connection)),
    removed: removed.filter(item => connection.holds(state.id, item.parentId)).map(item => item.id),
  };
}

/* tells what changed in the hierarchy, to each connection what is for it: the items that are new or changed, and the
   ones that are gone, as they were */
export function tellSolution(
  world: World,
  state: ProjectState,
  call: Call,
  upserted: Item[],
  removed: Item[] = [],
): void {
  const solution = state.kept.solution!;
  solution.revision++;
  world.server.changed.add(state.id);
  world.server.emit('Solution', state.id, solution.revision, call, SolutionChangesSchema, connection =>
    told(world, state, connection, upserted, removed),
  );
}

/* ends the events of a level and of every level below it */
export function collapse(state: ProjectState, connection: Connection | undefined, item: Item): void {
  connection?.let(
    state.id,
    subtree(state, item).map(one => one.id),
  );
}
