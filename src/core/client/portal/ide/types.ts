/* The shapes the IDE page works with: those of the contract with its tools (src/core/client/contract/types.ts), which the page
   implements, and those of the page's own parts. */
import type { Item, Severity } from '../../../storage';

export {
  type AgentMessage,
  type ChangedFile,
  type Changelist,
  type CheckoutWay,
  type Choice,
  type Commit,
  type CommitDetails,
  type Compared,
  type ConversationInfo,
  type DeepReadonly,
  type DocMode,
  type Done,
  type DrawnSetting,
  type EditCommand,
  EDITS,
  type Edits,
  type EntryColumn,
  type FailedStep,
  type Falsy,
  type FileNamed,
  type FileOf,
  type GitLog,
  type GitRef,
  type GitRemote,
  type HostingServiceInfo,
  type HeldEntry,
  type IconChoice,
  type IconGroup,
  type Item,
  type ItemChecked,
  type ItemInDocument,
  type KindInfo,
  type KindName,
  type LinkableDocument,
  type LinkableItem,
  type Note,
  type NoteBox,
  type NoteChange,
  type Offer,
  type Outgoing,
  type Point,
  type Problem,
  type PropAction,
  type PropActions,
  type PropControl,
  type PropField,
  type PropGroup,
  type PropMany,
  type PropRow,
  type PropSheet,
  type PropSlider,
  type PropSliderValue,
  type PropStepper,
  type PropSwatches,
  type Relation,
  type RepoLink,
  type ResetWay,
  type Severity,
  type Shelved,
  type ShelvedFile,
  type ShownProblem,
  type Swatch,
  type ToolboxEntry,
  type ToolboxGroup,
  type ToolName,
  type ToolProblem,
  type ToolSetting,
  type UpdateWay,
  type Vcs,
  type View,
  type ViewMode,
  type Ways,
} from '../../contract/types';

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
