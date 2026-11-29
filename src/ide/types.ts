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
  Item,
  KindInfo,
  KindName,
  KnowledgeDocument,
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
  Severity,
  StepType,
  TextDocument,
  TimelineDocument,
  ToolName,
  ViewMode,
  Vcs,
  WardleyDocument,
} from '../storage';

/* The Properties tool window shows a sheet: groups of rows, and a row is a label with a text or a control. */
export type PropControl =
  { name: 1; lock: boolean } | { icon: 1; lock: boolean } | { mode: 1 } | { all: 1 } | { ref: 1 };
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
