/* The shapes the IDE page works with. What comes from the storage is defined there and passed on here; the rest is what
   the page's own parts show. The shape of what one tool keeps is in the folder of that tool. */
import type { Item, Severity } from '../../storage';

export type {
  CanvasView as View,
  CheckDocument,
  DeepReadonly,
  DocMode,
  FileOf,
  FlowDocument,
  FormDocument,
  FormField,
  GeoDocument,
  GeoFeature,
  GeoValue,
  Geometry,
  GraphEdge,
  GraphLayout,
  GraphNode,
  GraphValue,
  Item,
  KindInfo,
  KindName,
  KnowledgeGraphDocument,
  MapDocument,
  MapLayer,
  Note,
  NoteBox,
  NoteChange,
  OntologyDocument,
  Point,
  Position,
  Problem,
  Relation,
  RepoLink,
  Severity,
  StepType,
  ToolName,
  ViewMode,
  Vcs,
} from '../../storage';

/* something to choose: what is kept, and what it is called */
export type Choice = readonly [value: string, label: string];
/* A field of a part of a tool that can be changed: a text, a longer one (long), a tick (tick, where a text that is
   not empty is a tick), or one of a list (options). set is told what it holds once it was changed. A field of
   several things that do not have the same (differs) holds nothing and says that they differ, until one is set for
   all of them. */
export interface PropField {
  field: string;
  set: (value: string) => void;
  options?: readonly Choice[];
  long?: boolean;
  tick?: boolean;
  lock?: boolean;
  differs?: boolean;
}
/* several things a part of a tool has, each of which can be taken away, and the ones that can be added */
export interface PropMany {
  many: readonly Choice[];
  options: readonly Choice[];
  add: (value: string) => void;
  remove: (value: string) => void;
  lock?: boolean;
}
/* One of a palette, each shown in its colour: what is kept, what it is called, and the colour as a style has it.
   swatch is the one that is picked; one that is none of them picks none. A palette of several things that do not
   have the same colour (differs) picks none and says that they differ. */
export type Swatch = readonly [value: string, label: string, css: string];
export interface PropSwatches {
  swatch: string;
  swatches: readonly Swatch[];
  set: (value: string) => void;
  lock?: boolean;
  differs?: boolean;
}
/* something that is done to a part of a tool, as taking it away */
export interface PropAction {
  action: string;
  icon: string;
  run: () => void;
}
/* The Properties tool window shows a sheet: groups of rows, and a row is a label with a text or a control. */
export type PropControl =
  | { name: 1; lock: boolean }
  | { icon: 1; lock: boolean }
  | { mode: 1 }
  | { all: 1 }
  | { ref: 1 }
  | PropField
  | PropMany
  | PropSwatches
  | PropAction;
export type PropRow = [label: string, value: string | PropControl, red?: boolean | number];
export type PropGroup = [title: string, rows: PropRow[]];
export type Falsy = false | null | undefined | '' | 0;
export interface PropSheet {
  icon: string;
  colour?: string;
  title: string;
  subtitle: string;
  groups: (PropGroup | Falsy)[];
}

export type PanelId = 'explorer' | 'commit' | 'properties' | 'toolbox' | 'problems' | 'agent' | 'git';
/* The three sides a tool window is docked at, and the six places they come to, as a JetBrains IDE has them: every side
   has two groups, of which each shows one tool window, so a side shows two at once, one above the other at the left
   and the right and one beside the other at the bottom. */
export type DockId = 'left' | 'right' | 'bottom';
export type PlaceId = 'left-top' | 'left-bottom' | 'bottom-left' | 'bottom-right' | 'right-top' | 'right-bottom';
/* a file of the File System view, as the page makes it for an item */
export type FileItem = Item & { readonly pseudo: true };
export type SeverityFilter = Record<Severity, boolean>;
