/* What the text of an item's stored form reads as, per tool. A backend writes these and a tool reads them; in this
   concept every one of them is JSON, except the text an editor shows as it is. */

/* Diagram of a pipeline: steps on a grid, and the arrows between them by index */
export type StepType = 'Source' | 'Validate' | 'Transform' | 'Map' | 'Sink' | 'Stage' | 'Gate' | 'Deploy' | 'Test';
/* a step that is new and not committed, or one with an error */
export type StepFlag = 'new' | 'err';
export interface FlowDocument {
  nodes: { n: string; t: StepType; x: number; y: number; f?: StepFlag }[];
  edges: [from: number, to: number][];
}

/* Diagram of an ontology model: what each of its entity types holds, by the id of the entity type's item, and the
   relations between them */
export interface EntityContent {
  /* attributes as "name: type", and which of them are required */
  attrs: string[];
  req?: boolean[];
  /* its place in the diagram */
  x?: number;
  y?: number;
  /* the model it is defined in, when it is a reference */
  ext?: string;
}
export interface OntologyDocument {
  entities: Record<string, EntityContent>;
  relations: [fromId: string, toId: string, label: string][];
}

/* Designer of a data schema */
export type SchemaField = [name: string, type: string, required: boolean, constraint: string, mapsTo: string];
export interface SchemaSettings {
  format: string;
  version: string;
  compat: string;
}
export interface SchemaDocument {
  fields: SchemaField[];
  settings: SchemaSettings;
  /* the ids of the items that use it; worked out by the backend, not written */
  usedBy?: string[];
}

/* Designer of a portal page: its sections as they will look */
export type SectionType = 'nav' | 'hero' | 'cards' | 'map' | 'chart' | 'form' | 'table' | 'footer' | 'title' | 'drop';
export interface PageSection {
  type: SectionType;
  /* what the section is called */
  name: string;
  /* the item of the project the section is, by its id, where the component is one of the project's own */
  component?: string;
  html: string;
  /* what its data comes from, and how often; unbound marks a section that needs a binding and has none */
  binding: string;
  refresh: string;
  unbound?: boolean;
}
export interface PageDocument {
  sections: PageSection[];
  /* the components the toolbox offers, and where they come from */
  components: string[];
  from: string;
}

/* Designer of an analysis view */
export interface DashboardDocument {
  /* where it reads from and how fresh it is */
  note: string;
  /* the three figures at the top: label, value, note */
  k: [label: string, value: string, note: string][];
  /* the line chart: title, unit, the name of the second line, and the level and swing of the curve */
  lt: string;
  lu: string;
  l2: string;
  base: number;
  amp: number;
  /* the bar chart: title and bars */
  bt: string;
  bars: [label: string, value: number][];
}

/* Designer of form-based settings. One setting is its label, the control it gets and its value; a reference names an
   item and carries its id. */
export type FormField =
  | [label: string, type: 'sel' | 'text' | 'mono' | 'num' | 'area' | 'secret', value: string]
  | [label: string, type: 'ref', value: string, itemId: string]
  | [label: string, type: 'tog', value: boolean]
  | [label: string, type: 'chips', value: string[]];
export type FormSection = [title: string, fields: FormField[]];
export interface FormDocument {
  sections: FormSection[];
}

/* Designer of a test suite, an evaluation set or a validation procedure */
export type CheckRow = [what: string, result: 'Passed' | 'Failed' | 'Not run', owner: string];
export interface CheckDocument {
  rows: CheckRow[];
  /* when and where it last ran, in a few words */
  lastRun: string;
}

/* Editor of documentation: Markdown, here already as the rich text it shows as */
export interface TextDocument {
  html: string;
}

/* The tools of knowledge management. In each of them an element can name another item of the project, by its id (link):
   the element then leads to that item. */

/* Diagram of a mind map: one central topic, and under it the branches, each with its own */
export interface MindNode {
  text: string;
  note?: string;
  link?: string;
  children?: MindNode[];
}
export interface MindMapDocument {
  root: MindNode;
}

/* Diagram of a timeline: lanes with the periods in them, and the moments that matter. A time is a month, as
   "2027-03". */
export interface TimelinePeriod {
  name: string;
  from: string;
  to: string;
  colour?: string;
  link?: string;
}
export interface TimelineMoment {
  name: string;
  at: string;
  link?: string;
}
export interface TimelineDocument {
  lanes: { name: string; periods: TimelinePeriod[] }[];
  moments: TimelineMoment[];
}

/* Diagram of a dependency graph: what there is to do, and what each needs to be there first, by index */
export type DependencyState = 'done' | 'doing' | 'blocked' | 'todo';
export interface DependencyNode {
  name: string;
  state?: DependencyState;
  owner?: string;
  link?: string;
}
export interface DependencyDocument {
  nodes: DependencyNode[];
  edges: [node: number, needs: number][];
}

/* Designer of a knowledge base: a table of entries, each with a value for every property */
export type KnowledgeProperty = 'title' | 'text' | 'select' | 'date' | 'person' | 'number';
export interface KnowledgeEntry {
  cells: string[];
  link?: string;
}
export interface KnowledgeDocument {
  properties: { name: string; type: KnowledgeProperty }[];
  entries: KnowledgeEntry[];
}

/* Diagram of a Gartner hype cycle: the trends on the curve, by how far along it they are (0 to 100), and how long each
   has to go to the plateau */
export type Plateau = 'under 2 years' | '2 to 5 years' | '5 to 10 years' | 'over 10 years' | 'obsolete before';
export interface HypeTrend {
  name: string;
  at: number;
  plateau: Plateau;
  note?: string;
  link?: string;
}
export interface HypeCycleDocument {
  trends: HypeTrend[];
}

/* Diagram of a Wardley map: the components of a value chain by how visible they are to the user (0 to 1, 1 the user)
   and how evolved (0 genesis to 1 commodity), and what needs what, by index */
export interface WardleyComponent {
  name: string;
  visibility: number;
  evolution: number;
  /* the user the chain starts with */
  user?: boolean;
  /* where it is evolving to */
  evolving?: number;
  link?: string;
}
export interface WardleyDocument {
  components: WardleyComponent[];
  needs: [component: number, needs: number][];
}

/* Diagram of causal loops: variables, what makes what go up (+) or down (-), late or at once, and the loops that
   makes. A variable is placed by its top left corner, a loop by the middle of its mark. */
export interface CausalVariable {
  name: string;
  x: number;
  y: number;
  link?: string;
}
export interface CausalLink {
  from: number;
  to: number;
  sign: '+' | '-';
  delay?: boolean;
}
export interface CausalLoop {
  name: string;
  type: 'R' | 'B';
  x: number;
  y: number;
}
export interface CausalLoopDocument {
  variables: CausalVariable[];
  links: CausalLink[];
  loops: CausalLoop[];
}

/* Designer of hierarchical requirements: goals, what they need, and what that needs in turn */
export type RequirementState = 'Draft' | 'Approved' | 'Implemented' | 'Verified';
export type RequirementPriority = 'Must' | 'Should' | 'Could';
export interface Requirement {
  id: string;
  title: string;
  text?: string;
  state?: RequirementState;
  priority?: RequirementPriority;
  link?: string;
  children?: Requirement[];
}
export interface RequirementsDocument {
  requirements: Requirement[];
}
