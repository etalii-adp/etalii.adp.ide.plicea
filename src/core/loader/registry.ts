/* What each loaded version of a tool registered on a side, so that it can be taken back (the lifecycle of a tool at run
   time): a version is entered when its code was loaded, with what it put where (its kinds, the public faces it lends,
   its style sheet, what it holds open), and unloaded once nothing runs it any more. Unloading calls what the tool's own
   statement says to do when it goes (dispose, ToolService and ToolClient) and then what the side that entered it says
   takes back what it registered, in that order, so that a tool lets go of what it holds while what it was given is
   still there. Nothing here knows a tool, a page or the program: each side enters what it registered itself.

   Code that was imported cannot be taken out of the memory of Node or of a browser: unloading takes back everything
   that reaches it, so that nothing runs it any more, and the same version loaded again is loaded anew where the side
   that loads it asks for it by another address (the hash of its package). */

/* what a loaded version registered: a few words for what reads the registry, and what takes it back */
export interface Registered {
  /* the tool and the version, as its package says them */
  readonly tool: string;
  readonly version: string;
  /* what it registered, by what it is: kinds, faces, styles, functions, anything a side names */
  readonly holds: Readonly<Record<string, readonly string[]>>;
  /* what the tool's statement says to do when it goes, where it says anything */
  readonly dispose?: () => void | Promise<void>;
  /* what takes back what the side registered of it */
  readonly takeBack?: () => void | Promise<void>;
}

/* The versions of tools that are loaded on a side, by a key of the side's own, each unloaded before another takes
   its key. */
export class LoadedRegistry {
  private readonly entered = new Map<string, Registered>();

  /* enters a version by a key of the side's own; one entered under that key before is unloaded first */
  async enter(key: string, registered: Registered): Promise<string[]> {
    const failed = this.entered.has(key) ? await this.unload(key) : [];
    this.entered.set(key, registered);
    return failed;
  }
  has(key: string): boolean {
    return this.entered.has(key);
  }
  /* what is entered, by key, in the order it was entered */
  all(): ReadonlyMap<string, Registered> {
    return this.entered;
  }
  /* Unloads one version: its own dispose, then what takes back what was registered. It is gone from the registry
     whatever fails; what failed is answered in words, for the Problems. */
  async unload(key: string): Promise<string[]> {
    const one = this.entered.get(key);
    if (!one) {
      return [];
    }
    this.entered.delete(key);
    const failed: string[] = [];
    for (const [step, what] of [
      [one.dispose, 'its dispose failed'],
      [one.takeBack, 'what it registered could not be taken back'],
    ] as const) {
      try {
        await step?.();
      } catch (error) {
        failed.push(`${one.tool} ${one.version} was unloaded, but ${what}: ${(error as Error).message}`);
      }
    }
    return failed;
  }
  /* unloads every version whose key is not among these, and answers what failed */
  async retain(keys: ReadonlySet<string>): Promise<string[]> {
    const failed: string[] = [];
    for (const key of [...this.entered.keys()]) {
      if (!keys.has(key)) {
        failed.push(...(await this.unload(key)));
      }
    }
    return failed;
  }
}
