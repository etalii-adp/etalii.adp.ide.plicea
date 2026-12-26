/* The shapes the IDE page works with: those of the contract with its tools (src/core/client/contract/types.ts), which the page
   implements, and those of the page's own parts. */
import type { Item, Severity } from '../../../storage';

export * from '../../contract/types';

export type PanelId =
  'explorer' | 'commit' | 'properties' | 'toolbox' | 'problems' | 'agent' | 'git' | 'debug' | 'console';
/* The three sides a tool window is docked at, and the six places they come to, as a JetBrains IDE has them: every side
   has two groups, of which each shows one tool window, so a side shows two at once, one above the other at the left
   and the right and one beside the other at the bottom. */
export type DockId = 'left' | 'right' | 'bottom';
export type PlaceId = 'left-top' | 'left-bottom' | 'bottom-left' | 'bottom-right' | 'right-top' | 'right-bottom';
/* a file of the File System view, as the page makes it for an item */
export type FileItem = Item & { readonly pseudo: true };
export type SeverityFilter = Record<Severity, boolean>;
