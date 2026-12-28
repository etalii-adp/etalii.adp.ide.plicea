/* What a guest's page lacks to show what is shared: the kinds whose tool Plicea does not come with. The page asks the
   person about each of them once, before it runs a tool the host made (client/collaborate/tools-sent.ts). */
import type { FormOf } from '../../../platform/service/sharing';
import type { HostMessage, SharedTool, Welcome } from '../protocol';

/* a kind this page has no tool for: the version of its tool that the host runs, where the host said it, and an item of
   the kind where a hierarchy is shared */
export interface Lack {
  readonly kind: string;
  readonly version?: string;
  readonly doc?: string;
}

/* The kinds this page lacks the tool of, each told of once. */
export class Lacking {
  private tools: readonly SharedTool[] = [];
  private readonly told = new Set<string>();

  /* the versions the host runs, which it says before it welcomes */
  hostRuns(message: Extract<HostMessage, { t: 'tools' }>): void {
    this.tools = message.tools;
  }
  /* tells what a welcome shares that this page has no tool for, and that it was not told of before; whether there is */
  tell(welcome: Welcome, formOf: FormOf, lacks: (lacking: readonly Lack[]) => void): boolean {
    const shared: Lack[] = welcome.items
      ? welcome.items.filter(item => item.open).map(({ id, kind }) => ({ kind, doc: id }))
      : [{ kind: welcome.trail.at(-1)?.kind ?? '' }];
    const lacking = shared.flatMap(one => {
      if (!one.kind || this.told.has(one.kind) || formOf(one.kind)) {
        return [];
      }
      this.told.add(one.kind);
      const version = this.tools.find(tool => tool.kind === one.kind)?.version;
      return [{ ...one, ...(version === undefined ? {} : { version }) }];
    });
    if (lacking.length) {
      lacks(lacking);
    }
    return !!lacking.length;
  }
}
