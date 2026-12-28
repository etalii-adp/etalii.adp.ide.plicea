/* What branches.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { MenuEntry, MenuItem } from '../../../../../../core/client/portal/tool/kit';
import { useState } from 'preact/hooks';

/* One line under a heading of the popup: a branch or a tag with what can be done with it, or a folder of the branches
   whose names start as it is called. key says which it is, and under which folders it is. */
export interface BranchLine {
  key: string;
  label: string;
  depth: number;
  folder?: boolean;
  /* the branch that is checked out */
  current?: boolean;
  icon?: string;
  /* how many commits it has to take in and to push */
  hint?: string | undefined;
  actions?: MenuEntry[];
}

export interface BranchGroup {
  heading: string;
  lines: readonly BranchLine[];
}

/* what Branches is drawn with (useBranches) */
export interface DrawnBranches {
  choose: (item: MenuItem) => void;
  query: string;
  setQuery: Dispatch<StateUpdater<string>>;
  open: string;
  setOpen: Dispatch<StateUpdater<string>>;
  folded: ReadonlySet<string>;
  setFolded: Dispatch<StateUpdater<ReadonlySet<string>>>;
  found: Array<{ lines: readonly BranchLine[]; heading: string }>;
  offered: MenuItem[];
}

/* what Branches shows and what its events do, worked out before it is drawn */
export function useBranches({
  commands,
  groups,
  closed,
  choose,
}: {
  commands: readonly MenuItem[];
  groups: (query: string) => readonly BranchGroup[];
  closed: readonly string[];
  choose: (item: MenuItem) => void;
}): DrawnBranches {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState('');
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set(closed));
  const asked = query.trim().toLowerCase();
  /* a line shows where no folder above it is closed */
  const hidden = (key: string): boolean => [...folded].some(folder => key.startsWith(folder + '/'));
  const found = groups(asked)
    .map(group => ({ ...group, lines: asked ? group.lines : group.lines.filter(one => !hidden(one.key)) }))
    .filter(group => group.lines.length);
  const offered = commands.filter(command => !asked || command.label.toLowerCase().includes(asked));
  return { choose, query, setQuery, open, setOpen, folded, setFolded, found, offered };
}
