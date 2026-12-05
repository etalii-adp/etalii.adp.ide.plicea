/* The shapes of the YAML files of what the showcase draws around a project, one per file, and of the examples as the
   build reads them. The build reads all of it into one module (gen/data.ts) that is checked against these shapes, so a
   field that is missing or misspelt in a file fails the build. */
import type {
  CheckRow,
  DashboardDocument,
  FlowDocument,
  PageDocument,
  SchemaField,
  SectionType,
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
  | 'scribbles'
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
  /* the examples the showcase is built from */
  examples: {
    /* their folder in the repository they are in, which a link into that repository names its root from */
    inRepository: string;
    /* the folder of the project that opens, under it */
    opens: string;
    /* the day the moments in the files are of */
    asOf: string;
    /* what is on a computer beside an item and git ignores, by the name of the item */
    ignored: Record<string, string[]>;
  };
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

/* What an item that nobody wrote yet starts with, in the files per tool: by its kind, and for the rest. An item of an
   example starts with what its file in the example holds, and none of these. */

/* flows.yaml, checks.yaml, code.yaml */
export interface FlowsData {
  kinds: Partial<Record<KindName, FlowDocument>>;
}
export interface ChecksData {
  lastRun: string;
  kinds: Partial<Record<KindName, CheckRow[]>>;
}
export interface CodeData {
  kinds: Partial<Record<KindName, string>>;
  otherwise: string;
}

/* schemas.yaml */
export interface SchemasData {
  otherwise: SchemaField[];
  settings: { format: string; version: string; compat: string };
}

/* pages.yaml */
/* component names the item of the solution a section is, where it is one */
export interface SectionData {
  name: string;
  component?: string;
  binding: string;
  refresh: string;
  html: string;
  parts?: Record<string, string>;
}
export interface PagesData {
  otherwise: SectionType[];
  sections: Record<SectionType, SectionData>;
  unbound: { binding: string };
  library: { item: string; kind: KindName; more: string[]; from: string; own: { item: string; kind: KindName } };
}

/* dashboards.yaml */
export interface DashboardsData {
  note: string;
  otherwise: Omit<DashboardDocument, 'note'>;
}

/* forms.yaml */
export type FieldData = [
  label: string,
  type: 'sel' | 'text' | 'mono' | 'num' | 'area' | 'secret' | 'ref' | 'tog' | 'chips',
  value: string | boolean | string[],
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
  folders: Record<string, string>;
  otherwise: string;
  fresh: string;
}

/* files.yaml */
export interface FilesData {
  holds: Record<string, string>;
  sql: string;
  otherwise: string;
  /* what is on a computer beside an item and git ignores, which no example holds */
  texts: Record<string, string>;
}

/* The knowledge management example, examples/smart-charging-strategy: a second project, which is only ever made as a
   copy. The files of knowledge/ hold what is around it. */
export interface KnowledgeProjectData {
  id: string;
  name: string;
  /* its folder under examples/ */
  folder: string;
  about: string;
  icon: string;
  parts: string[];
  /* what the list of projects says of a copy */
  summary: string;
  git: GitData;
  workbench: WorkbenchData;
}
export interface KnowledgeExampleData {
  project: KnowledgeProjectData;
  documents: { otherwise: string };
}

/* admin.yaml: what the administration portal of the showcase is told beside the files of its data folder (spec 101,
   FR-050): what no file of a data folder has. */
export interface AdminSize {
  bytes: number;
  files: number;
}
export interface AdminRepositoryData {
  /* the address of its one remote, or none */
  remote: string;
  checkedOut: string;
  upstream: string;
  ahead: number;
  behind: number;
  changedFiles: number;
  branches: string[];
  last: { hash: string; author: string; date: string; subject: string };
  size: AdminSize;
}
export interface AdminData {
  version: string;
  dataFolder: string;
  administrator: { name: string; initials: string };
  /* the day the moments are of */
  asOf: string;
  /* how long a size takes to count, in milliseconds */
  countMs: number;
  /* by the folder of the user under users/ */
  users: Record<string, { lastSignIn: string; openSignIns: number }>;
  /* what is said of what is made here */
  otherwise: { workspace: AdminSize; repository: AdminSize };
  /* by the path of the clone from users/ */
  repositories: Record<string, AdminRepositoryData>;
  /* what git knows of the data folder, and the window as it opens the first time */
  git: GitData;
  workbench: WorkbenchData;
}

export interface Data {
  workspace: WorkspaceData;
  git: GitData;
  status: StatusData;
  workbench: WorkbenchData;
  agent: AgentData;
  flows: FlowsData;
  schemas: SchemasData;
  pages: PagesData;
  dashboards: DashboardsData;
  forms: FormsData;
  checks: ChecksData;
  documents: DocumentsData;
  code: CodeData;
  files: FilesData;
  knowledge: KnowledgeExampleData;
  admin: AdminData;
  /* the text of every file under examples/ but those of the data folder, by its path from there */
  examples: Record<string, string>;
  /* the text of every file of the example data folder, examples/administration, by its path from there */
  administration: Record<string, string>;
  /* the web pages among them, each as the document its tool is handed, by the id of the page: a page is three files
     (project-format.md, section 12), and its HTML is read where the examples are read */
  examplePages: Record<string, PageDocument>;
}
