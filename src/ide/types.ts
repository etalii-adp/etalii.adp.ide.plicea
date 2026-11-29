/* The shapes the IDE page works with. What comes from the storage is defined there and passed on here; the rest is what
   the page's own parts show. */
import type { Item, Severity } from '../storage';

export type {
  CanvasView as View,
  CausalLoopDocument,
  CheckDocument,
  DashboardDocument,
  DeepReadonly,
  DependencyDocument,
  DependencyState,
  DocMode,
  FlowDocument,
  FormDocument,
  FormField,
  HypeCycleDocument,
  HypeGraphDocument,
  Item,
  KindInfo,
  KindName,
  KnowledgeDocument,
  KnowledgeTableDocument,
  MindMapDocument,
  MindNode,
  Note,
  NoteBox,
  NoteChange,
  OntologyDocument,
  PageDocument,
  Plateau,
  Point,
  Problem,
  Relation,
  RepoLink,
  Requirement,
  RequirementsDocument,
  SchemaDocument,
  SchemaField,
  SchemaSettings,
  SectionType,
  TableProperty,
  TablePropertyType,
  TableRow,
  TableValue,
  TableView,
  Severity,
  StepType,
  TextDocument,
  TimelineDocument,
  TimelineElement,
  ToolName,
  ViewMode,
  Vcs,
  WardleyDocument,
} from '../storage';

/* something to choose: what is kept, and what it is called */
export type Choice = readonly [value: string, label: string];
/* A field of a part of a tool that can be changed: a text, a longer one (long), a tick (tick, where a text that is
   not empty is a tick), or one of a list (options). set is told what it holds once it was changed. */
export interface PropField {
  field: string;
  set: (value: string) => void;
  options?: readonly Choice[];
  long?: boolean;
  tick?: boolean;
  lock?: boolean;
}
/* several things a part of a tool has, each of which can be taken away, and the ones that can be added */
export interface PropMany {
  many: readonly Choice[];
  options: readonly Choice[];
  add: (value: string) => void;
  remove: (value: string) => void;
  lock?: boolean;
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
export type DockId = 'left' | 'right' | 'bottom';
/* a file of the File System view, as the page makes it for an item */
export type FileItem = Item & { readonly pseudo: true };
export type SeverityFilter = Record<Severity, boolean>;
