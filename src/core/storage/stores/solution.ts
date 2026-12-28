/* The solution: the hierarchy of a project, read a level at a time. It holds one object per item it was sent, for as
   long as the item exists, and brings it up to date when the backend tells of a change.

   The root and its children are read when the project opens. The children of another item are read when somebody holds
   its level open (the Explorer for a row that is open, the document area for the level it shows), and from then on the
   backend tells what changes among them; when nobody holds a level any more the backend is told, and tells no more of
   it. An item another store or a document names is revealed: the levels down to it are read, and none of them is held
   open. The items of a kind, wherever they are, are found the same way. */
import type { Done } from '../views/documents';
import type { Item } from '../views';
import type { Added } from './search';
import { Solution, SolutionChangesSchema } from '../gen/adp/storage/v1/solution_pb';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import { fromBinary } from '@bufbuild/protobuf';
import { ChangedSolution } from './solution/solution-changes';

/* The items of the open project, from its root, and the calls that change them. */
export class SolutionStore extends ChangedSolution {
  /* an empty name gives the item the icon of its kind again */
  setIcon(item: Item, icon: string): Promise<Done> {
    return this.call(Solution.method.setIcon, { itemId: item.id, icon });
  }
  /* an empty colour gives the icon of the item the colour of its kind again */
  setColour(item: Item, colour: string): Promise<Done> {
    return this.call(Solution.method.setColour, { itemId: item.id, colour });
  }
  /* a key the kind of a file item lets its entry carry, as the version of NVG; an empty value takes it out */
  setEntryKey(item: Item, key: string, value: string): Promise<Done> {
    return this.call(Solution.method.setEntryKey, { itemId: item.id, key, value });
  }
  /* the tools added to an item, each as the type of a tool without a version; none takes every tool away */
  setTools(item: Item, tools: readonly string[]): Promise<Done> {
    return this.call(Solution.method.setTools, { itemId: item.id, tools: [...tools] });
  }
  /* the kinds a level accepts, by their names: what a person may add to it */
  setAccepts(level: Item, accepts: readonly string[]): Promise<Done> {
    return this.call(Solution.method.setAccepts, { itemId: level.id, accepts: [...accepts] });
  }
  /* a link to the project in a folder of a repository, at a branch or a tag of it */
  async linkRepository(
    parent: Item,
    to: { repository: string; root: string; name: string; ref: string },
  ): Promise<Added> {
    const added = await this.call(Solution.method.link, { parentId: parent.id, ...to });
    return { item: await this.need(added.itemId), message: added.message };
  }
  setRef(item: Item, ref: string): Promise<Done> {
    return this.call(Solution.method.setRef, { itemId: item.id, ref });
  }
  updateLink(item: Item): Promise<Done> {
    return this.call(Solution.method.updateLink, { itemId: item.id });
  }
  protected override apply(event: Event): void {
    if (event.revision <= this.revision) {
      return;
    }
    /* a change was missed: everything is read again */
    if (event.revision !== this.revision + 1) {
      this.revision = event.revision;
      this.resync();
      return;
    }
    const changes = fromBinary(SolutionChangesSchema, event.changes);
    this.left = [];
    this.take(changes.upserted);
    this.drop(changes.removed);
    this.revision = event.revision;
    this.stale();
    /* an item that left a level and is not gone went to a level that is not open here: it is asked for where it is
       now, so a tab that shows it keeps showing it */
    for (const id of this.left) {
      if (!changes.removed.includes(id)) {
        this.seek(id);
      }
    }
    this.settle();
  }
}
