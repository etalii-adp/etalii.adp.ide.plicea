/* What dialog.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { VNode } from 'preact';

/** One item of the list: what it is known by here, its name, what is said under it, whether it is linked already, and
    whether it is chosen; one that cannot be chosen says why. */
export interface LinkRow {
  readonly id: string;
  readonly name: string;
  readonly under: string;
  readonly linked: boolean;
  readonly chosen: boolean;
  readonly why?: string;
}

/** A group of the list: a document with its icon, or a name; and what is said beside it. */
export interface LinkGroup {
  readonly id: string;
  readonly title: string;
  readonly beside: string;
  readonly icon?: VNode | undefined;
  readonly rows: readonly LinkRow[];
}

export interface LinkActions {
  filter: (text: string) => void;
  choose: (id: string) => void;
  name: (name: string) => void;
}
