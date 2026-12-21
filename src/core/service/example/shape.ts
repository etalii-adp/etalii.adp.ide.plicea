/* The shapes of the YAML files of what the example parts of the program's service say around the examples (etalii.adp
   spec 109, research R9), one per file. The build writes what the worker carries of them as modules (gen/) that are
   checked against these shapes, so a field that is missing or misspelt in a file fails the build. */

/* a kind of item, as the tool.ts of its tool names it; no list of them is kept here */
export type KindName = string;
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
  linkedRepository: { icon: string; refs: string[]; items: Array<{ name: string; kind: KindName }> };
  sinceFetch: string;
  environment: string;
  /* what the New Project wizard says of the project that opens, where it offers it as an example */
  example: { id: string; about: string; icon: string; parts: string[] };
  /* the examples the online version is built from */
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

/* status.yaml, workbench.yaml, agent.yaml */
export interface StatusData {
  problems: Array<{ severity: Severity; message: string; item: string }>;
  environments: Array<{ name: string; healthy: boolean; note: string }>;
  defaultRun: string;
}
export interface WorkbenchData {
  selected: string;
  document: string;
  tabs: string[];
  expanded: string[];
}
export interface AgentData {
  conversations: Array<{
    title: string;
    day: string;
    time: string;
    messages: Array<{ author: 'user' | 'agent'; time: string; text: string; items?: string[]; steps?: string[] }>;
  }>;
}

export interface Data {
  workspace: WorkspaceData;
  status: StatusData;
  workbench: WorkbenchData;
  agent: AgentData;
}
