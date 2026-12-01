/* The shapes of the YAML files the example data is written in, one per file. The build reads the files into one module
   (gen/data.ts) that is checked against these shapes, so a field that is missing or misspelt in a file fails the
   build. */
import type {
  CausalLoopDocument,
  CheckRow,
  DashboardDocument,
  DependencyDocument,
  GraphQueryDocument,
  GraphViewDocument,
  FlowDocument,
  GeoDocument,
  HypeCycleDocument,
  HypeGraphDocument,
  KnowledgeDocument,
  KnowledgeGraphDocument,
  KnowledgeTableDocument,
  MapDocument,
  MindMapDocument,
  RequirementsDocument,
  SchemaField,
  SectionType,
  TimelineDocument,
  WardleyDocument,
} from '../../documents';

export type KindName =
  | 'solution'
  | 'area'
  | 'group'
  | 'source'
  | 'pipeline'
  | 'schema'
  | 'entity'
  | 'ontology'
  | 'vocabulary'
  | 'kgraph'
  | 'graphview'
  | 'graphquery'
  | 'geodata'
  | 'geomap'
  | 'model'
  | 'prompt'
  | 'agent'
  | 'evalset'
  | 'dashboard'
  | 'notebook'
  | 'page'
  | 'theme'
  | 'component'
  | 'tscomponent'
  | 'typescript'
  | 'csapp'
  | 'csharp'
  | 'pyproject'
  | 'python'
  | 'release'
  | 'environment'
  | 'testsuite'
  | 'procedure'
  | 'mindmap'
  | 'timeline'
  | 'depgraph'
  | 'knowledgebase'
  | 'knowledgetable'
  | 'hypegraph'
  | 'hypecycle'
  | 'wardley'
  | 'causalloop'
  | 'requirements'
  | 'doc'
  | 'code'
  | 'file';
/* modified, or added and not committed */
export type Change = 'modified' | 'added';
export type Severity = 'error' | 'warning' | 'info';
/* a value that is the same for every item, or one for some items, by the name they have in solution.yaml, and another
   for the rest */
export type Choice<T> = T | { items: Record<string, T>; otherwise: T };
/* what an item holds by its name, and what every other item of a kind holds */
interface Held<T> {
  items: Record<string, T>;
  kinds: Partial<Record<KindName, T>>;
}

/* workspace.yaml */
export interface ProjectData {
  name: string;
  initials: string;
  colour: string;
  path: string;
  branch: string;
  about: string;
  opened: string;
  asset: boolean;
}
export interface WorkspaceData {
  version: string;
  workspace: string;
  user: { name: string; email: string; initials: string };
  password: string;
  answerMs: number;
  providers: string[];
  /* the one project that opens, and what the others say */
  opens: string;
  closed: string;
  projects: ProjectData[];
  /* a repository to offer when one is linked in, the level it is offered under, and what a linked repository brings */
  suggestedLink: { repository: string; name: string; refs: string[]; under: string };
  linkedRepository: { icon: string; refs: string[]; items: { name: string; kind: KindName }[] };
  sinceFetch: string;
  environment: string;
  /* what the New Project wizard says of the project that opens, where it offers it as an example */
  example: { id: string; about: string; icon: string; parts: string[] };
}

/* solution.yaml */
export interface ItemData {
  name: string;
  kind: KindName;
  icon?: string;
  /* the name it has on disk where that is not made from its name */
  file?: string;
  accepts?: KindName[];
  view?: 'logical' | 'files';
  link?: { repository: string; ref: string; refs: string[] };
  /* the files its folder holds beside its items, and the ones git ignores */
  files?: string[];
  ignoredFiles?: string[];
  /* the flows between its children and the shared layout of its canvas, by the names of the children */
  flows?: { from: string; to: string }[];
  layout?: { item: string; x: number; y: number }[];
  /* the notes on its canvas: where and how large, the colour, who added it, how many days ago and at what time of day,
     and the text as Markdown */
  notes?: {
    x: number;
    y: number;
    width: number;
    height: number;
    colour: string;
    author: string;
    days: number;
    time: string;
    text: string;
  }[];
  children?: ItemData[];
}
export interface SolutionData {
  key: string;
  path: string;
  root: ItemData;
}

/* git.yaml */
export interface GitData {
  branch: string;
  upstream: string;
  ahead: number;
  behind: number;
  fetched: string;
  suggestedMessage: string;
  /* the people who commit to the project */
  people: string[];
  refs: { name: string; kind: 'local' | 'remote' | 'tag'; at: string }[];
  commits: {
    hash: string;
    lane: number;
    parents: string[];
    message: string;
    author: string;
    when: string;
    days: number;
    touched: { item: string; state: Change }[];
  }[];
  changes: { item: string; files: { path: string; state: Change }[] }[];
  items: { item: string; state: Change; lastAuthor: string; lastDays: number }[];
}

/* status.yaml, workbench.yaml, agent.yaml */
export interface StatusData {
  problems: { severity: Severity; message: string; item: string }[];
  environments: { name: string; healthy: boolean; note: string }[];
  defaultRun: string;
}
export interface WorkbenchData {
  selected: string;
  document: string;
  tabs: string[];
  expanded: string[];
}
export interface AgentData {
  conversations: {
    title: string;
    day: string;
    time: string;
    messages: { author: 'user' | 'agent'; time: string; text: string; items?: string[]; steps?: string[] }[];
  }[];
}

/* flows.yaml, checks.yaml, code.yaml */
export type FlowsData = Held<FlowDocument>;
export interface ChecksData extends Held<CheckRow[]> {
  lastRun: string;
}
export interface CodeData extends Held<string> {
  otherwise: string;
}

/* ontology.yaml */
export interface ModelData {
  entities: { name: string; x: number; y: number; attrs: string[]; definedIn?: string }[];
  relations: { from: string; to: string; label: string }[];
}
export interface OntologyData {
  models: Record<string, ModelData>;
}

/* schemas.yaml */
export interface SchemasData {
  items: Record<string, SchemaField[]>;
  otherwise: SchemaField[];
  usedBy: Record<string, string[]>;
  settings: { format: Choice<string>; version: string; compat: string };
}

/* pages.yaml */
/* component names the item of the solution a section is, where it is one */
export interface SectionData {
  name: string;
  component?: string;
  binding: string;
  refresh: string;
  html: string;
  parts?: Record<string, Choice<string>>;
}
export interface PagesData {
  items: Record<string, SectionType[]>;
  otherwise: SectionType[];
  sections: Record<SectionType, SectionData>;
  unbound: { binding: string; sections: Record<string, SectionType[]> };
  library: { item: string; kind: KindName; more: string[]; from: string; own: { item: string; kind: KindName } };
}

/* dashboards.yaml */
export interface DashboardsData {
  note: string;
  items: Record<string, Omit<DashboardDocument, 'note'>>;
  otherwise: string;
}

/* forms.yaml */
export type FieldData = [
  label: string,
  type: 'sel' | 'text' | 'mono' | 'num' | 'area' | 'secret' | 'ref' | 'tog' | 'chips',
  value: Choice<string | boolean | string[]>,
];
export interface FormSectionData {
  title: string;
  fields: FieldData[];
}
export interface FormsData {
  kinds: Partial<Record<KindName, FormSectionData[]>>;
  otherwise: FormSectionData[];
}

/* documents.yaml */
export interface DocumentsData {
  items: Record<string, string>;
  folders: Record<string, string>;
  otherwise: string;
  fresh: string;
}

/* files.yaml */
export interface FilesData {
  holds: Record<string, string>;
  sql: string;
  otherwise: string;
  texts: Record<string, string>;
}

/* The knowledge management example, in the files of knowledge/: a second project, which is only ever made as a copy.
   In each of its documents link names the item an element leads to, by the name the item has in its solution.yaml;
   in a knowledge table the target of a relation and the value of a link name an item so too. */
export interface KnowledgeProjectData {
  id: string;
  name: string;
  about: string;
  icon: string;
  parts: string[];
  /* what the list of projects says of a copy */
  summary: string;
  git: GitData;
  workbench: WorkbenchData;
}
/* what the items of one tool hold, by their names */
interface Items<T> {
  items: Record<string, T>;
}
export interface KnowledgeExampleData {
  project: KnowledgeProjectData;
  solution: SolutionData;
  mindmaps: Items<MindMapDocument>;
  timelines: Items<TimelineDocument>;
  dependencies: Items<DependencyDocument>;
  bases: Items<KnowledgeDocument>;
  tables: Items<KnowledgeTableDocument>;
  hypecycles: Items<HypeCycleDocument>;
  hypegraphs: Items<HypeGraphDocument>;
  wardley: Items<WardleyDocument>;
  loops: Items<CausalLoopDocument>;
  requirements: Items<RequirementsDocument>;
  documents: Items<string> & { otherwise: string };
}

/* every file, by its name */
/* graphs.yaml: the knowledge graphs, the views and the queries, each by the name of its item. link names an item of
   solution.yaml */
export interface GraphsData {
  graphs: Record<string, KnowledgeGraphDocument>;
  views: Record<string, GraphViewDocument>;
  queries: Record<string, GraphQueryDocument>;
}

/* geo.yaml: the GeoJSON data and the map views, each by the name of its item. data of a layer names an item of the
   project, which the storage gives as that item's id. */
export interface GeoData {
  sets: Record<string, GeoDocument>;
  maps: Record<string, MapDocument>;
}

export interface Data {
  workspace: WorkspaceData;
  solution: SolutionData;
  git: GitData;
  status: StatusData;
  workbench: WorkbenchData;
  agent: AgentData;
  flows: FlowsData;
  ontology: OntologyData;
  schemas: SchemasData;
  pages: PagesData;
  dashboards: DashboardsData;
  forms: FormsData;
  checks: ChecksData;
  documents: DocumentsData;
  code: CodeData;
  files: FilesData;
  graphs: GraphsData;
  geo: GeoData;
  knowledge: KnowledgeExampleData;
}
