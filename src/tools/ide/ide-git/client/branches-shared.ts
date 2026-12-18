/* What branches.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { MenuEntry } from '../../../../core/client/common/tool/kit';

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
  hint?: string;
  actions?: MenuEntry[];
}

export interface BranchGroup {
  heading: string;
  lines: readonly BranchLine[];
}
