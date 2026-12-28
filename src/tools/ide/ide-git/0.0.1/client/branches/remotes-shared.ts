/* What remotes.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { RemoteSetup, type GitRemote, type HostingServiceInfo } from '../../../../../../core/client/portal/tool/kit';
import { useState } from 'preact/hooks';

export type Part =
  | { is: 'list' }
  | { is: 'add'; setup: RemoteSetup }
  | { is: 'edit'; remote: GitRemote }
  | { is: 'remove'; remote: GitRemote };

/* what DefineRemote shows and what its events do, worked out before it is drawn */
export function useDefineRemote({ setup, name }: { setup: RemoteSetup; name: string }): {
  redraw: Dispatch<StateUpdater<number>>;
  setup: RemoteSetup;
  name: string;
} {
  const [, redraw] = useState(0);
  return { redraw, setup, name };
}

/* what ManageRemotes is drawn with (useManageRemotes) */
export interface DrawnManageRemotes {
  repositories: ReadonlyArray<{ id: string; name: string; nowhere: boolean }>;
  readOnly: boolean;
  newSetup: () => RemoteSetup;
  root: string;
  setRoot: Dispatch<StateUpdater<string>>;
  why: string;
  fixed: boolean;
  part: Part;
  setPart: Dispatch<StateUpdater<Part>>;
  redraw: Dispatch<StateUpdater<number>>;
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  address: string;
  setTyped: Dispatch<StateUpdater<string>>;
  busy: boolean;
  list: readonly GitRemote[];
  toList: () => void;
  confirm: () => void;
  keys: (event: KeyboardEvent) => void;
}

/* what ManageRemotes shows and what its events do, worked out before it is drawn */
export function useManageRemotes({
  remotes,
  repositories = [],
  root: first = '',
  linkedWhy = () => '',
  services,
  projectName,
  adding,
  readOnly = false,
  add,
  rename,
  setAddress,
  remove,
}: {
  /* the remotes of a repository of the project, by its root: empty for the project's own */
  remotes: (root: string) => readonly GitRemote[];
  /* the repositories of the project where it has linked ones, each marked where it goes nowhere (FR-010) */
  repositories?: ReadonlyArray<{ id: string; name: string; nowhere: boolean }>;
  /* the repository shown first */
  root?: string;
  /* why the remotes of a repository are not changed here: a linked one is read, and nothing of it is changed */
  linkedWhy?: (root: string) => string;
  services: readonly HostingServiceInfo[];
  projectName: () => string;
  /* the set-up of a new remote is open to start with */
  adding: boolean;
  /* the remotes are shown and nothing of them is changed */
  readOnly?: boolean;
  add: (name: string, address: string, root: string) => Promise<boolean>;
  rename: (from: string, to: string, root: string) => Promise<boolean>;
  setAddress: (name: string, address: string, root: string) => Promise<boolean>;
  remove: (name: string, root: string) => Promise<boolean>;
}): DrawnManageRemotes {
  const newSetup = (): RemoteSetup => new RemoteSetup(services, projectName, services[0]?.id ?? 'other');
  const [root, setRoot] = useState(first);
  const why = linkedWhy(root);
  const fixed = readOnly || !!why;
  const [part, setPart] = useState<Part>(adding && !why ? { is: 'add', setup: newSetup() } : { is: 'list' });
  const [, redraw] = useState(0);
  const [name, setName] = useState(adding ? 'origin' : '');
  const [address, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const list = remotes(root);
  const toList = (): void => {
    setPart({ is: 'list' });
  };
  /* carries out what the open part asks, and goes back to the list once it was done */
  const run = async (what: () => Promise<boolean>): Promise<void> => {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      if (await what()) {
        toList();
      }
    } finally {
      setBusy(false);
    }
  };
  const confirm = (): void => {
    if (part.is === 'add') {
      if (part.setup.check()) {
        redraw(n => n + 1);
        return;
      }
      void run(() => add(name.trim(), part.setup.address(), root));
    } else if (part.is === 'edit') {
      const from = part.remote;
      void run(async () => {
        const to = name.trim();
        if (to !== from.name && !(await rename(from.name, to, root))) {
          return false;
        }
        return address.trim() === from.address || setAddress(to, address.trim(), root);
      });
    } else if (part.is === 'remove') {
      const named = part.remote.name;
      void run(() => remove(named, root));
    }
  };
  const keys = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' || part.is === 'list' || !(event.target instanceof HTMLInputElement)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    confirm();
  };
  return {
    repositories,
    readOnly,
    newSetup,
    root,
    setRoot,
    why,
    fixed,
    part,
    setPart,
    redraw,
    name,
    setName,
    address,
    setTyped,
    busy,
    list,
    toList,
    confirm,
    keys,
  };
}
