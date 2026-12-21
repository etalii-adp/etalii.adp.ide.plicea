/* Which levels of a hierarchy a connection holds open, and what it is therefore sent of it. A connection is one page
   behind the wire. It is sent the children of a level it expanded, and from
   then on what changes among them; of a level it does not hold open it is sent how many children there are. */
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
    if (!levels) {
      this.open.set(projectId, (levels = new Set()));
    }
    levels.add(itemId);
  }
  /* lets go of levels; what is told of them from then on is how many children they have */
  let(projectId: string, itemIds: Iterable<string>): void {
    const levels = this.open.get(projectId);
    if (levels) {
      for (const id of itemIds) {
        levels.delete(id);
      }
    }
  }
  /* the levels of a project that are open */
  held(projectId: string): string[] {
    return [...(this.open.get(projectId) ?? [])];
  }
}
