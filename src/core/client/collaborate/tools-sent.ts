/* The tools a shared view lacks (etalii.adp spec 102): a document of a tool that Plicea does not come with is shown by
   the tool of the host, which runs in this browser once the person agreed to it, and not before: until then nothing of
   it is asked for. What the host sends is taken in by this page as the IDE page takes in a version a project runs
   (common/tools-loaded.ts), and by the worker that holds the shared documents. */
import { h, type ComponentChild } from 'preact';
import { $ } from '../common/dom';
import type { ToolClient } from '../contract/statement';
import { PAGE_TOOLS } from '../../loader/client/page-tools';
import { loadedOfSent, sentIn, sidesOf, type ToolSent } from '../../loader/sent';
import type { GuestCollaboration } from '../../storage/collaborate/guest/guest-collaboration';
import type { Lack } from '../../storage/collaborate/guest/lacking';
import { TOOL } from '../../storage/collaborate/protocol';
import { RunTool } from './forms.tsx';
import { withTools } from './tools-given';

/* what the code of a tool for the pages holds */
interface ClientSide {
  readonly client?: ToolClient;
  readonly faces?: Readonly<Record<string, object>>;
}

/* the tools that were taken in, which the worker of this page is given too */
let taken: readonly ToolSent[] = [];
export const toolsTaken = (): readonly ToolSent[] => taken;

/* Runs the tools the host sent, each once, but those Plicea comes with, which stay its own. */
async function takeIn(sent: readonly ToolSent[]): Promise<void> {
  const own = new Map(sent.map(one => [one.package.tool, one]));
  taken = [...own.values()].filter(one => !PAGE_TOOLS.comesWith(one.package.tool));
  const sides = sidesOf<ClientSide>(taken, 'client');
  PAGE_TOOLS.placeFaces(
    new Map([...sides].map(([tool, side]) => [tool, () => side().then(made => made.faces)] as const)),
  );
  const loaded = await loadedOfSent(taken);
  const clients = new Map<string, ToolClient | undefined>();
  for (const one of loaded) {
    const made = await sides.get(one.package.tool)?.();
    const kind = one.shared.kind?.name;
    if (kind && PAGE_TOOLS.versionOf(kind) === undefined) {
      clients.set(kind, made?.client);
    }
  }
  for (const { package: said, files } of taken) {
    if (said.style) {
      const style = document.createElement('style');
      style.dataset.toolVersion = `${said.tool}@${said.version}`;
      style.textContent = files[said.style] ?? '';
      document.head.append(style);
    }
  }
  PAGE_TOOLS.runs(
    new Map(loaded.map(one => [one.package.tool, one.package.version])),
    new Map(loaded.flatMap(one => (one.shared.kind ? [[one.shared.kind.name, one.package.tool] as const] : []))),
  );
  PAGE_TOOLS.shown.place(clients);
  await withTools(loaded);
}

/* how the page shows a step, says that it loads, and says why the document cannot be shown */
export interface Steps {
  step: (what: ComponentChild) => void;
  loads: () => void;
  cannot: (words: string) => void;
}

/** Asks the person whether the tools the page lacks may run here, and runs them after a yes; the host is then asked for
    what it shares anew. After a no a hierarchy is shown without the items of those tools, and one document is not. */
export function offerTools(guest: GuestCollaboration, lacking: readonly Lack[], { step, loads, cannot }: Steps): void {
  const several = lacking.some(one => one.doc !== undefined);
  const leave = (words: string): void => {
    void guest.leave();
    cannot(words);
  };
  const run = async (): Promise<void> => {
    loads();
    try {
      const sent: ToolSent[] = [];
      for (const { doc } of lacking) {
        sent.push(...sentIn(await guest.ask(TOOL, '{}', doc)));
      }
      await takeIn(sent);
    } catch (error) {
      /* the end of the collaboration was said already */
      if (!guest.over) {
        leave(`The tool could not be run: ${error instanceof Error ? error.message : String(error)}`);
      }
      return;
    }
    guest.again();
  };
  step(h(RunTool, { lacking, several }));
  $('#co-run').addEventListener('click', () => void run());
  $('#co-without').addEventListener('click', () => {
    if (several) {
      loads();
      guest.again();
    } else {
      leave('Its tool was not run, so it is not shown. Open the link again to choose anew.');
    }
  });
}
