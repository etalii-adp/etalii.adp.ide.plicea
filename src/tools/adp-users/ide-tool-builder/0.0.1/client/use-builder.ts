/* What an open .adpt file shows and does, kept while it is open. */
import { useEffect, useRef, useState } from 'preact/hooks';

import { type BuilderDocument, emptyDocument, whole } from '../document';
import { CAME, type Came, CHANGED, type Standing } from '../format/answers';
import { addUsualNeeds, setApplies, setDetails, setNeed, setReaches } from '../format/edits';
import type { FoundIcons, KnownTool } from '../format/work';
import { tool as itself } from '../tool';
import type { BuilderPage, BuilderShown, Dialogs, Doing } from './screens/page';

/* what outlives the page of an item: the tools Plicea comes with, which stay as they are while it runs, and what the
   code of each came to last, so that it is still there when a person comes back from a file of it */
let known: readonly KnownTool[] = [];
const last = new Map<string, Came>();
export const toolsKnown = (): readonly KnownTool[] => known;

const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const DONE: ReadonlySet<Doing> = new Set<Doing>(['check', 'run_tests', 'try_out', 'build', 'load']);

/** Works out what the page draws of an .adpt file. */
export function useBuilder(shown: BuilderShown, dialogs: Dialogs): BuilderPage {
  const { host, item, locked } = shown;
  const doc = whole(shown.doc ?? emptyDocument());
  const [standing, setStanding] = useState<Standing | undefined>();
  const [doing, setDoing] = useState<Doing | undefined>();
  const [, drawn] = useState(0);
  const again = (): void => {
    drawn(count => count + 1);
  };
  const failed = (error: unknown): void => {
    host.problems.failed(item, worded(error));
  };
  /* what is done with the code is read from the file, so what is being written is waited for */
  const writing = useRef<Promise<unknown>>(Promise.resolve());
  const change = (by: (doc: BuilderDocument) => void): void => {
    if (!locked) {
      writing.current = shown.change(by).catch(failed);
    }
  };
  /* how it stands is asked again rather than said, since the file it is asked of may be wrong, or have another name
     by now: then nothing stands */
  const look = async (): Promise<void> => {
    await writing.current;
    try {
      setStanding(await host.service.call<Standing>(item, 'state'));
      if (!known.length) {
        known = await host.service.call<readonly KnownTool[]>(item, 'list_tools');
        host.shell.redraw({ view: true });
        again();
      }
    } catch {
      setStanding(undefined);
    }
  };
  useEffect(() => {
    void look();
  }, [item.id, JSON.stringify(shown.doc)]);
  useEffect(() => {
    const type = `adp/${itself.kind.called}`;
    const mine = (body: unknown): body is { item: string; came: Came } => (body as { item?: string }).item === item.id;
    const stops = [
      host.service.on(type, CAME, body => {
        if (mine(body)) {
          last.set(item.id, body.came);
          again();
        }
      }),
      host.service.on(type, CHANGED, body => {
        if (mine(body)) {
          void look();
        }
      }),
    ];
    return () => {
      stops.forEach(stop => {
        stop();
      });
    };
  }, [item.id]);

  const run = async (what: Doing, args: Readonly<Record<string, unknown>>): Promise<void> => {
    setDoing(what);
    try {
      await writing.current;
      const is = await host.service.call(item, what, args);
      if (DONE.has(what)) {
        const came = { did: what, is };
        last.set(item.id, came as Came);
      }
    } catch (error) {
      failed(error);
    }
    await look();
    setDoing(undefined);
  };
  const page: BuilderPage = {
    shown,
    doc,
    locked,
    canDo: !locked && !host.service.forGuest,
    standing,
    tools: known,
    came: last.get(item.id),
    doing,
    set: asked => {
      change(now => {
        setDetails(now, asked, !!standing?.files.length);
      });
    },
    apply: asked => {
      change(now => {
        setApplies(now, asked);
      });
    },
    reach: asked => {
      change(now => {
        setReaches(now, asked);
      });
    },
    need: tool => {
      change(now => {
        setNeed(now, tool);
      });
      shown.pick(tool);
    },
    usual: () => {
      change(addUsualNeeds);
    },
    run: (what, args = {}) => {
      if (!doing) {
        void run(what, args);
      }
    },
    open: (path, at) => {
      if (standing) {
        host.shell.openText(`${standing.folder}/${path}`, at).catch(failed);
      }
    },
    copy: () => {
      dialogs.copy(page);
    },
    version: () => {
      dialogs.version(page);
    },
    icon: () => {
      dialogs.icon(page);
    },
    icons: words =>
      host.service.call<FoundIcons>(item, 'find_icons', { words }).catch((error: unknown) => {
        failed(error);
        return { icons: [], more: 0 };
      }),
    trust: () => {
      dialogs.trust(page);
    },
  };
  return page;
}
