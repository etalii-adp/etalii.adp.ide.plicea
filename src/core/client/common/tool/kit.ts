/* What every tool is built from and that holds nothing of the window: the shapes of the data a tool reads and hands
   back, the arithmetic of zooming, the parts several tools draw and are worked with alike, and the helpers of the DOM
   they draw with. The parts several tools share are kept on the tools' side (src/core/client/common/tool/shared/), where the
   page uses them too. None of it reads the page of its own accord, so a template may import it as well as a script; what
   a tool asks of the page is the host's (host.ts, contract.ts). checks.mjs holds that nothing this file imports, to
   the end, is a module that holds state of the window. Two parts ask the host: Leads, for the icon of the item it names,
   and later, which draws the window again once a tool it loaded is there. */

/* the shapes of the data a tool reads and hands back */
export type {
  AgentMessage,
  ConversationInfo,
  ChangedFile,
  Changelist,
  CheckoutWay,
  Commit,
  CommitDetails,
  Compared,
  Done,
  FileNamed,
  FileOf,
  GitRef,
  GitRemote,
  HostingServiceInfo,
  IconGroup,
  ItemInDocument,
  LinkableDocument,
  LinkableItem,
  Outgoing,
  ResetWay,
  Shelved,
  ShelvedFile,
  UpdateWay,
  Vcs,
  Choice,
  DeepReadonly,
  Item,
  KindInfo,
  KindName,
  Point,
  PropControl,
  PropField,
  PropGroup,
  PropRow,
  PropAction,
  PropActions,
  PropMany,
  PropSlider,
  PropStepper,
  PropSwatches,
  PropSheet,
  Relation,
  Edits,
  Offer,
  Severity,
  ItemChecked,
  ShownProblem,
  FailedStep,
  ToolboxEntry,
  ToolboxGroup,
  ToolProblem,
  ViewMode,
  Ways,
  DrawnSetting,
  ToolSetting,
} from '../../contract/types';
export type { MenuEntry, MenuItem } from '../page-base';
export type {
  Adding,
  Collaborator,
  Doing,
  HostAdministration,
  HostCollaborate,
  Named,
  Presence,
  ProjectStorage,
  Storage,
  UpdateMethod,
} from '../../contract/contract';
export type {
  DebugBreakpoint,
  DebugConnection,
  DebugEvent,
  DebugFrame,
  DebugScope,
  DebugThread,
  DebugVariable,
  HostDebug,
  PageDebug,
  ToolHost,
} from '../../contract/host-shell';
export type {
  PageCompleted,
  PageLanguage,
  PagePlace,
  PageFix,
  PageRenamed,
  PagePart,
  PageFollowing,
  PageSharing,
  RunConfiguration,
  WindowDocument,
} from '../../contract/page-parts';
export type { ServingTool, PageReach, PartOwn, PartState, SharedPage } from '../../contract/page-reach';

/* zooming a plane around a point */
export { ZOOM_STEP, zoomedAround, type PlaneView } from './shared/zoom';
/* what the mouse does on every canvas, as the Settings dialog's Canvas page sets it */
export {
  addsToSelection,
  framesOnEmpty,
  GESTURES,
  menuAfterPress,
  moveButton,
  movesFromAnywhere,
  wheelTurn,
} from './shared/gestures';

/* what a tool is to the document area, the curves of a diagram, dragging on a plane, the rows of a sheet */
export {
  added,
  choice,
  sought,
  curve,
  curveLeft,
  drag,
  later,
  onPlane,
  removes,
  reveal,
  perView,
  numbered,
  slid,
  toolBy,
  typed,
  widthOf,
  type KeptView,
  type Sheets,
  type Shown,
  type Tool,
} from './parts';
/* the parts most tools draw */
export { Add, Arrow, Nothing, Remove, Required, Waiting } from './shared/shared/small-parts.tsx';
export { LevelHead, Steady, Search, Side, After, StatusNote, Surface, ZoomBar } from './shared/shared.tsx';
export { GRID, placeOver, middle, intoView, middleOf, REVEAL, showMiddle, useZoom } from './shared/shared';
/* selecting on a canvas, and drawing arrows on one: the same on every canvas */
export {
  idsOf,
  joined,
  pickedOf,
  placesOf,
  relationWays,
  RELATION,
  SELECT,
  selectEntry,
  toggled,
  type HeldSelect,
  useHeldSelect,
  useLive,
  spaceHeld,
  wayOfKey,
} from './shared/select/held-select';
export { besideEverything, canvasKeys, selectingOf } from './shared/select';
/* where the elements of a document went when somebody else changed it, and the element whose name is typed in place */
export { followIds, followWords, placeNow, type Followed } from './shared/places';
export { followParts, type FilePart } from './shared/followed-parts';
export { useFollowed } from './shared/use-followed';
export { useRenaming } from './shared/renaming';
export { ArrowEnds } from './shared/relate.tsx';
export { relate, thingAt } from './shared/relate';
export { Leads } from './leads.tsx';
export { ItemIcon } from './leads';
/* what a tool draws of a collaboration (spec 102) */
export { Figure, PointerMark, PresenceRow, SelectionFrame } from './presence.tsx';

export { safeHtml, safeSheet } from './shared/safe-html';
/* what the rich views of the text documents share (spec 107): a document drawn as its blocks, typed in where it is read */
export { RichText } from './shared/rich.tsx';
export { type Form, type RichFormat, type ShownNode } from './shared/rich';
export { richLinks } from './shared/rich-links';
/* the notes of a document that a tool draws on its own canvas: typed in, moved, resized and coloured alike */
export { StickyNotes } from './shared/sticky.tsx';
export { useStickyNotes, type StickyNotesOf } from './shared/sticky';
export type { StickyView } from './shared/note';
/* when something was added, in full */
export { inFull } from '../../../storage/text';
/* the widths a page is looked at in: a web page's and an HTML document's */
export { Widths } from './shared/widths.tsx';

/* the helpers of the DOM a tool draws with, dragging, and the names and ids a tool makes */
export { $, $$, $maybe, clamp, draw, drop, escapeHtml, hit, raise, redraw } from '../page-base';
export { KEYS, keyScope, pressed, shownKeys, twice, type KeyScope } from '../page-base';
export { Sash } from './shared/sash.tsx';
export { atEnd, useFollowEnd } from './shared/follow-end';
/* every row of tabs, the open documents' look (common/css/tabs.css): no tool draws a tab of its own */
export { Tab, TabCount, TabStrip } from './shared/tabs.tsx';
/* what a row of a tree says after its item's name, on the name's baseline (common/css/base.css) */
export { RowNote } from './shared/row-note.tsx';
/* how many commits there are to take in and to push, drawn as the title bar draws them */
export { SyncCount } from './shared/sync-count.tsx';
export { type SyncWay } from './shared/sync-count';
/* the one animated sign that something is being worked on, in the colour of its text and at any size */
export { InfinitySpark } from './shared/infinity-spark.tsx';
export { RemoteSetup } from './shared/repository';
export { Repository } from './shared/repository.tsx';
export { follow, still, take } from '../page-base';
export { free } from './shared/free';
/* what an element that takes the focus and is no field or button is, and the keys that press it */
export { pressKeys, REGION, SPLITTER, SURFACE } from './shared/focus';
/* a name made into a key, as a file name is made of it: a helper of names, not of the storage it lives in */
export { slug } from '../../../storage/rules/names-and-paths';
